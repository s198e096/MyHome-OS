// Eval runner for the ask-assistant edge function. Imports the REAL
// production logic from ../llm.ts and ../home-context.ts (runOpenAILoop,
// buildHomeContext, buildSystemPrompt) so this suite can never
// silently drift from what's actually deployed. These modules have no
// Deno.serve of their own -- only ../index.ts does, and this runner never
// imports that -- so there's nothing to guard against starting a server.
//
// Runs full runOpenAILoop with MODEL (override with --model=<id>) against
// the real OpenAI API (no mocking -- that's the whole point; needs
// OPENAI_API_KEY) and an in-memory fake Supabase client (see
// fake-supabase.ts), checked against TOOL_CALL_EXAMPLES' expected tool +
// resulting DB state.
//
// Usage (from this eval/ directory):
//   deno run --allow-net --allow-env --env-file=.env run.ts
//   deno run --allow-net --allow-env --env-file=.env run.ts --only=add-fridge,remind-roof
//   deno run --allow-net --allow-env --env-file=.env run.ts --model=<other model id>
//   deno run --allow-net --allow-env --env-file=.env run.ts --delay-ms=500 (space requests out)
//
// Run with no --only from a terminal and it shows a menu to run everything
// or pick individual examples instead.
//
// Put OPENAI_API_KEY=... in eval/.env (already covered by the repo's
// blanket ".env*" gitignore rule, so it's never committed).
//
// Every run writes full per-example detail to eval/results/<timestamp>.json,
// in addition to the console summary.

import { MODEL, runOpenAILoop, type TokenUsage, type ToolCallLogEntry } from "../llm.ts";
import { buildHomeContext, buildSystemPrompt } from "../home-context.ts";
import { createFakeSupabase, type Row } from "./fake-supabase.ts";
import { TOOL_CALL_EXAMPLES, type ToolCallExample } from "./golden-examples.ts";

// ---------- rate limiting ----------

// Off by default (paid OpenAI keys have generous rate limits). If a run hits
// a 429, pass --delay-ms=<n>: rather than sprinkle sleeps through ../llm.ts
// (production code), fetch is wrapped here so EVERY OpenAI request the eval
// makes -- including each round-trip inside a multi-step tool loop -- is
// spaced at least this far apart.
const DEFAULT_DELAY_MS = 0;

export function parseDelayArg(): number {
  const arg = Deno.args.find((a) => a.startsWith("--delay-ms="));
  const val = Number(arg?.split("=")[1]);
  return arg && Number.isFinite(val) && val >= 0 ? val : DEFAULT_DELAY_MS;
}

export function throttleOpenAIFetch(delayMs: number) {
  if (delayMs <= 0) return;
  const realFetch = globalThis.fetch;
  let nextAllowedAt = 0;
  globalThis.fetch = async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
    if (url.startsWith("https://api.openai.com/")) {
      const now = Date.now();
      const startAt = Math.max(now, nextAllowedAt);
      nextAllowedAt = startAt + delayMs;
      if (startAt > now) await new Promise((r) => setTimeout(r, startAt - now));
    }
    return realFetch(input, init);
  };
}

export function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------- tool-call suite ----------

type ToolCallResult = {
  id: string;
  description: string;
  message: string;
  expectedTool: string | null;
  actionsPerformed: string[];
  // Every tool call the model made, including failed ones and their error.
  toolCalls: ToolCallLogEntry[];
  // What actually changed in the fake database during this example.
  dbChanges: DbChanges;
  pass: boolean;
  reason?: string;
  reply: string;
  // Tokens the example used, over every round of its tool loop.
  usage: TokenUsage;
};

type DbChanges = {
  created: Record<string, Row[]>;
  updated: Record<string, { before: Row; after: Row }[]>;
  deleted: Record<string, Row[]>;
};

// Diffs the seed against the fake store after the run: rows with a new id
// are "created", seeded rows whose contents changed are "updated", seeded
// rows that are gone are "deleted". Tables with no changes are left out.
export function diffStore(before: Record<string, Row[]>, after: Record<string, Row[]>): DbChanges {
  const changes: DbChanges = { created: {}, updated: {}, deleted: {} };
  for (const table of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const rows = after[table] ?? [];
    const seedById = new Map((before[table] ?? []).map((r) => [r.id, r]));
    const afterIds = new Set(rows.map((r) => r.id));
    const created = rows.filter((r) => !seedById.has(r.id));
    const updated = rows
      .filter((r) => seedById.has(r.id) && JSON.stringify(seedById.get(r.id)) !== JSON.stringify(r))
      .map((r) => ({ before: seedById.get(r.id)!, after: { ...r } }));
    const deleted = (before[table] ?? []).filter((r) => !afterIds.has(r.id));
    if (created.length) changes.created[table] = created.map((r) => ({ ...r }));
    if (updated.length) changes.updated[table] = updated;
    if (deleted.length) changes.deleted[table] = deleted.map((r) => ({ ...r }));
  }
  return changes;
}

function fieldMatches(actual: unknown, expected: unknown): boolean {
  if (typeof expected === "number") return Number(actual) === expected;
  return String(actual ?? "").toLowerCase().includes(String(expected).toLowerCase());
}

function checkNewRow(
  table: string,
  before: Record<string, Row[]>,
  after: Record<string, Row[]>,
  expectedArgs: ToolCallExample["expectedArgs"],
  today: string
): { pass: boolean; reason?: string } {
  const beforeIds = new Set((before[table] ?? []).map((r) => r.id));
  const newRows = (after[table] ?? []).filter((r) => !beforeIds.has(r.id));
  if (newRows.length === 0) return { pass: false, reason: `no new row inserted into "${table}"` };
  const row = newRows[newRows.length - 1];
  if (!expectedArgs) return { pass: true };
  for (const [key, expected] of Object.entries(expectedArgs)) {
    const expectedVal = typeof expected === "function" ? expected(today) : expected;
    if (!fieldMatches(row[key], expectedVal)) {
      return { pass: false, reason: `field "${key}": expected ~"${expectedVal}", got "${row[key]}"` };
    }
  }
  return { pass: true };
}

function checkCompleteTask(
  before: Record<string, Row[]>,
  after: Record<string, Row[]>,
  expectedArgs: ToolCallExample["expectedArgs"]
): { pass: boolean; reason?: string } {
  const taskId = expectedArgs?.task_id;
  if (typeof taskId === "string") {
    const row = (after.tasks ?? []).find((r) => r.id === taskId);
    if (!row) return { pass: false, reason: `task "${taskId}" not found after completion` };
    if (row.completed !== true) return { pass: false, reason: `task "${taskId}" not marked completed` };
    const seedRow = (before.tasks ?? []).find((r) => r.id === taskId);
    if (seedRow?.recurrence) {
      const beforeIds = new Set((before.tasks ?? []).map((r) => r.id));
      const newRows = (after.tasks ?? []).filter((r) => !beforeIds.has(r.id) && r.completed === false);
      if (newRows.length === 0) {
        return { pass: false, reason: `task recurs ("${seedRow.recurrence}") but no next occurrence was scheduled` };
      }
    }
  }
  return { pass: true };
}

// The receipt was saved with the new expense: a new document points at it.
function checkReceiptOnNewExpense(before: Record<string, Row[]>, after: Record<string, Row[]>): { pass: boolean; reason?: string } {
  const beforeExpenseIds = new Set((before.expenses ?? []).map((r) => r.id));
  const newExpenses = (after.expenses ?? []).filter((r) => !beforeExpenseIds.has(r.id));
  const expense = newExpenses[newExpenses.length - 1];
  const beforeDocIds = new Set((before.documents ?? []).map((r) => r.id));
  const receipt = (after.documents ?? []).find((d) => !beforeDocIds.has(d.id) && d.expense_id === expense?.id);
  return receipt ? { pass: true } : { pass: false, reason: "the receipt photo wasn't saved with the new expense (no new document with its expense_id)" };
}

// The table and id argument of each edit/delete tool.
const ROW_TOOLS: Record<string, { table: string; idArg: string }> = {
  update_task: { table: "tasks", idArg: "task_id" },
  delete_task: { table: "tasks", idArg: "task_id" },
  update_expense: { table: "expenses", idArg: "expense_id" },
  delete_expense: { table: "expenses", idArg: "expense_id" },
  update_system: { table: "systems", idArg: "system_id" },
  delete_system: { table: "systems", idArg: "system_id" },
  update_document: { table: "documents", idArg: "document_id" },
};

// An edit: the row named by the id argument now has the expected values
// (every other expectedArgs key is a column).
function checkUpdatedRow(
  tool: string,
  after: Record<string, Row[]>,
  expectedArgs: ToolCallExample["expectedArgs"],
  today: string
): { pass: boolean; reason?: string } {
  const { table, idArg } = ROW_TOOLS[tool];
  const id = expectedArgs?.[idArg];
  if (typeof id !== "string") return { pass: true };
  const row = (after[table] ?? []).find((r) => r.id === id);
  if (!row) return { pass: false, reason: `${table} row "${id}" not found after the edit` };
  for (const [key, expected] of Object.entries(expectedArgs ?? {})) {
    if (key === idArg) continue;
    const expectedVal = typeof expected === "function" ? expected(today) : expected;
    if (!fieldMatches(row[key], expectedVal)) {
      return { pass: false, reason: `field "${key}": expected ~"${expectedVal}", got "${row[key]}"` };
    }
  }
  return { pass: true };
}

// A delete: the row named by the id argument is gone, and no other row of
// that table is.
function checkDeletedRow(
  tool: string,
  before: Record<string, Row[]>,
  after: Record<string, Row[]>,
  expectedArgs: ToolCallExample["expectedArgs"]
): { pass: boolean; reason?: string } {
  const { table, idArg } = ROW_TOOLS[tool];
  const id = expectedArgs?.[idArg];
  if (typeof id !== "string") return { pass: true };
  const afterIds = new Set((after[table] ?? []).map((r) => r.id));
  if (afterIds.has(id)) return { pass: false, reason: `${table} row "${id}" was not deleted` };
  const others = (before[table] ?? []).filter((r) => r.id !== id && !afterIds.has(r.id));
  if (others.length) return { pass: false, reason: `also deleted other ${table} row(s): ${others.map((r) => r.id).join(", ")}` };
  return { pass: true };
}

// What one tool-call example produced: the model's reply and tool calls,
// plus the fake DB before (seed) and after (store) the run.
export type ToolCallExecution = {
  reply: string;
  actionsPerformed: string[];
  toolCallLog: ToolCallLogEntry[];
  usage: TokenUsage;
  seed: Record<string, Row[]>;
  store: Record<string, Row[]>;
};

// Runs one example's message through the real runOpenAILoop against a fake
// DB seeded from the example. No grading -- see gradeToolCallExample.
export async function executeToolCallExample(
  openaiKey: string,
  model: string,
  ex: Pick<ToolCallExample, "seed" | "history" | "message" | "attachedPhotoUrls">
): Promise<ToolCallExecution> {
  const seed = {
    systems: ex.seed?.systems ?? [],
    tasks: ex.seed?.tasks ?? [],
    expenses: ex.seed?.expenses ?? [],
    documents: ex.seed?.documents ?? [],
  };
  const fakeSupabase = createFakeSupabase(seed);
  const homeContext = buildHomeContext(null, seed.systems, seed.tasks, [], 0, {
    expenses: [...seed.expenses].sort((a, b) => String(b.date).localeCompare(String(a.date))),
    documents: seed.documents,
  });
  const systemPrompt = buildSystemPrompt(homeContext);

  // Attached photos are given the way index.ts lists them in the message
  // text. No input_image parts: the example URLs aren't real files.
  const photos = ex.attachedPhotoUrls ?? [];
  const content = photos.length
    ? `${ex.message || "(photo attached)"}\n\n[Attached photo URLs, in order: ${photos.join(" ")}]`
    : ex.message;

  const { reply, actionsPerformed, toolCallLog, usage } = await runOpenAILoop(
    openaiKey,
    model,
    systemPrompt,
    [...(ex.history ?? []), { role: "user", content }],
    fakeSupabase,
    { attachedPhotoUrls: photos }
  );
  return { reply, actionsPerformed, toolCallLog, usage, seed, store: fakeSupabase._store };
}

// Grades an execution against the example's expected tool, args and
// forbidden tools.
export function gradeToolCallExample(
  ex: Pick<ToolCallExample, "expectedTool" | "expectedArgs" | "forbidTools" | "expectReceiptOnNewExpense">,
  run: ToolCallExecution,
  today: string
): { pass: boolean; reason?: string } {
  const { actionsPerformed, seed, store } = run;
  const forbidden = (ex.forbidTools ?? []).filter((t) => actionsPerformed.includes(t));
  if (forbidden.length > 0) {
    return { pass: false, reason: `called tool(s) it shouldn't need: ${forbidden.join(", ")}` };
  }
  if (ex.expectedTool === null) {
    return actionsPerformed.length === 0
      ? { pass: true }
      : { pass: false, reason: `expected no tool call, got: ${actionsPerformed.join(", ")}` };
  }
  if (!actionsPerformed.includes(ex.expectedTool)) {
    return {
      pass: false,
      reason: `expected tool "${ex.expectedTool}", actions performed: ${actionsPerformed.join(", ") || "(none)"}`,
    };
  }
  if (ex.expectedTool === "add_system") return checkNewRow("systems", seed, store, ex.expectedArgs, today);
  if (ex.expectedTool === "add_task") return checkNewRow("tasks", seed, store, ex.expectedArgs, today);
  if (ex.expectedTool === "add_expense") {
    const outcome = checkNewRow("expenses", seed, store, ex.expectedArgs, today);
    if (!outcome.pass || !ex.expectReceiptOnNewExpense) return outcome;
    return checkReceiptOnNewExpense(seed, store);
  }
  if (ex.expectedTool === "add_document") return checkNewRow("documents", seed, store, ex.expectedArgs, today);
  if (ex.expectedTool === "complete_task") return checkCompleteTask(seed, store, ex.expectedArgs);
  if (ex.expectedTool.startsWith("update_") && ROW_TOOLS[ex.expectedTool]) {
    return checkUpdatedRow(ex.expectedTool, store, ex.expectedArgs, today);
  }
  if (ex.expectedTool.startsWith("delete_") && ROW_TOOLS[ex.expectedTool]) {
    return checkDeletedRow(ex.expectedTool, seed, store, ex.expectedArgs);
  }
  return { pass: true };
}

async function runToolCallSuite(openaiKey: string, model: string, examples: ToolCallExample[]): Promise<ToolCallResult[]> {
  const results: ToolCallResult[] = [];
  const today = todayUTC();
  console.log(`\nRunning ${examples.length} tool-call examples against ${model}...`);

  for (const ex of examples) {
    const execution = await executeToolCallExample(openaiKey, model, ex);
    const { reply, actionsPerformed, toolCallLog, usage, seed } = execution;
    const outcome = gradeToolCallExample(ex, execution, today);

    results.push({
      id: ex.id,
      description: ex.description,
      message: ex.message,
      expectedTool: ex.expectedTool,
      actionsPerformed,
      toolCalls: toolCallLog,
      dbChanges: diffStore(seed, execution.store),
      pass: outcome.pass,
      reason: outcome.reason,
      reply,
      usage,
    });

    const tag = outcome.pass ? "PASS" : "FAIL";
    console.log(`[${tag}] "${ex.message}"`);
    console.log(`       actions: [${actionsPerformed.join(", ")}]${outcome.reason ? ` -- ${outcome.reason}` : ""}`);
    console.log(`       tokens: ${formatUsage(usage)}`);
    for (const c of toolCallLog.filter((c) => !c.ok)) {
      console.log(`       failed call: ${c.name}(${JSON.stringify(c.input)}) -> ${c.result}`);
    }
  }
  return results;
}

// ---------- main ----------

export function formatUsage(u: TokenUsage): string {
  return `${u.total} total (${u.input} in, ${u.cachedInput} of them cached; ${u.output} out, ${u.reasoning} of them reasoning; ${u.rounds} round${u.rounds === 1 ? "" : "s"})`;
}

// Non-interactive selection: --only=id1,id2 (ids from golden-examples.ts),
// or everything.
function selectionFromArgs(): ToolCallExample[] {
  const onlyVal = Deno.args.find((a) => a.startsWith("--only="))?.split("=")[1];
  if (!onlyVal) return TOOL_CALL_EXAMPLES;
  const ids = new Set(onlyVal.split(",").map((s) => s.trim()).filter(Boolean));
  const known = new Set(TOOL_CALL_EXAMPLES.map((x) => x.id));
  const unknown = [...ids].filter((id) => !known.has(id));
  if (unknown.length) console.log(`Unknown example id(s), ignored: ${unknown.join(", ")}`);
  return TOOL_CALL_EXAMPLES.filter((x) => ids.has(x.id));
}

// Parses "1,3,5-8" into 0-based indexes within [0, max).
function parseNumberList(input: string, max: number): number[] {
  const out = new Set<number>();
  for (const part of input.split(",").map((s) => s.trim()).filter(Boolean)) {
    const range = /^(\d+)\s*-\s*(\d+)$/.exec(part);
    const [lo, hi] = range ? [Number(range[1]), Number(range[2])] : [Number(part), Number(part)];
    if (!Number.isInteger(lo) || !Number.isInteger(hi)) continue;
    for (let n = Math.min(lo, hi); n <= Math.max(lo, hi); n++) if (n >= 1 && n <= max) out.add(n - 1);
  }
  return [...out].sort((a, b) => a - b);
}

// Interactive picker, shown when run with no --only from a terminal.
function selectionFromPrompt(): ToolCallExample[] {
  const all = TOOL_CALL_EXAMPLES;
  console.log("\nWhat do you want to run?");
  console.log(`  1) Everything            (${all.length} examples)`);
  console.log("  2) Pick individual examples");
  const choice = (prompt("Choice [1-2]:", "1") ?? "1").trim();
  if (choice !== "2") return all;

  const width = String(all.length).length;
  all.forEach((ex, i) => {
    const msg = ex.message.length > 60 ? ex.message.slice(0, 57) + "..." : ex.message;
    console.log(`  ${String(i + 1).padStart(width)}) ${ex.id.padEnd(28)} "${msg}"`);
  });
  return parseNumberList(prompt("\nNumbers to run (e.g. 1,4,10-12):") ?? "", all.length).map((i) => all[i]);
}

async function main() {
  const hasSelectionArgs = Deno.args.some((a) => a.startsWith("--only="));
  const selection = !hasSelectionArgs && Deno.stdin.isTerminal() ? selectionFromPrompt() : selectionFromArgs();
  if (selection.length === 0) {
    console.log("Nothing selected -- exiting.");
    return;
  }
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  if (!openaiKey) {
    console.log("No OPENAI_API_KEY set -- put it in eval/.env");
    Deno.exit(1);
  }
  const delayMs = parseDelayArg();
  throttleOpenAIFetch(delayMs);
  if (delayMs > 0) console.log(`Spacing OpenAI requests ${delayMs}ms apart.`);
  const toolCallModel = Deno.args.find((a) => a.startsWith("--model="))?.split("=")[1] || MODEL;

  const toolcalls = await runToolCallSuite(openaiKey, toolCallModel, selection);
  const report = { runAt: new Date().toISOString(), toolCallModel, toolcalls };
  // (Token totals are per example in toolcalls[].usage.)

  console.log("\n" + "-".repeat(50));
  const pass = toolcalls.filter((r) => r.pass).length;
  console.log(`Tool-call accuracy:  ${pass}/${toolcalls.length} (${Math.round((100 * pass) / toolcalls.length)}%)`);
  const sum = (k: keyof TokenUsage) => toolcalls.reduce((n, r) => n + r.usage[k], 0);
  const totalUsage: TokenUsage = {
    input: sum("input"), cachedInput: sum("cachedInput"), output: sum("output"),
    reasoning: sum("reasoning"), total: sum("total"), rounds: sum("rounds"),
  };
  console.log(`Tokens, all examples: ${formatUsage(totalUsage)}`);
  console.log(`Tokens, average per example: ${Math.round(totalUsage.total / toolcalls.length)}`);

  const stamp = new Date().toISOString().replace(/[:.]/g, "-");
  const outPath = `./results/${stamp}.json`;
  await Deno.writeTextFile(outPath, JSON.stringify(report, null, 2));
  console.log(`Full details written to ${outPath}`);

  if (pass < toolcalls.length) Deno.exit(1);
}

// Only when run directly, so other scripts can import the helpers above.
if (import.meta.main) await main();
