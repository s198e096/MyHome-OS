// Eval runner for the ask-assistant edge function. Imports the REAL
// production logic from ../llm.ts and ../home-context.ts (classifyComplexity,
// runOpenAILoop, buildHomeContext, buildSystemPrompt) so this suite can never
// silently drift from what's actually deployed. These modules have no
// Deno.serve of their own -- only ../index.ts does, and this runner never
// imports that -- so there's nothing to guard against starting a server.
//
// Two suites, run against the real OpenAI API (no mocking -- that's the
// whole point). Both need OPENAI_API_KEY.
//
//   routing    - classifyComplexityStrict's simple/complex labels vs
//                ROUTING_EXAMPLES (strict, so an API error stops the run
//                instead of silently counting as "complex").
//   toolcalls  - full runOpenAILoop with SIMPLE_MODEL (override with
//                --model=<id>, e.g. --model=gpt-6.2-sol) against an in-memory
//                fake Supabase client (see fake-supabase.ts), checked
//                against TOOL_CALL_EXAMPLES' expected tool + resulting DB
//                state.
//
// Usage (from this eval/ directory):
//   deno run --allow-net --allow-env --env-file=.env run.ts
//   deno run --allow-net --allow-env --env-file=.env run.ts --suite=routing
//   deno run --allow-net --allow-env --env-file=.env run.ts --suite=toolcalls
//   deno run --allow-net --allow-env --env-file=.env run.ts --only=add-fridge,remind-roof
//   deno run --allow-net --allow-env --env-file=.env run.ts --suite=toolcalls --model=gpt-6.2-sol
//   deno run --allow-net --allow-env --env-file=.env run.ts --delay-ms=500 (space requests out)
//
// Run with no --suite/--only from a terminal and it shows a menu to pick
// a suite or individual examples instead.
//
// Put OPENAI_API_KEY=... in eval/.env (already covered by the repo's
// blanket ".env*" gitignore rule, so it's never committed).
//
// Every run writes full per-example detail to eval/results/<timestamp>.json,
// in addition to the console summary.

import { classifyComplexityStrict, runOpenAILoop, SIMPLE_MODEL, type ToolCallLogEntry } from "../llm.ts";
import { buildHomeContext, buildSystemPrompt } from "../home-context.ts";
import { createFakeSupabase, type Row } from "./fake-supabase.ts";
import {
  ROUTING_EXAMPLES,
  TOOL_CALL_EXAMPLES,
  type RoutingExample,
  type ToolCallExample,
} from "./golden-examples.ts";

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

// ---------- routing suite ----------

type RoutingResult = { id: string; message: string; expected: string; actual: string; pass: boolean };

async function runRoutingSuite(openaiKey: string, examples: RoutingExample[]): Promise<RoutingResult[]> {
  const results: RoutingResult[] = [];
  console.log(`\nRunning ${examples.length} routing examples...`);
  for (const ex of examples) {
    const actual = await classifyComplexityStrict(openaiKey, ex.message, ex.previousAssistant);
    const pass = actual === ex.expected;
    results.push({ id: ex.id, message: ex.message, expected: ex.expected, actual, pass });
    const tag = pass ? "PASS" : "FAIL";
    const context = ex.previousAssistant ? ` (after "${ex.previousAssistant}")` : "";
    console.log(`[${tag}] "${ex.message}"${context} -> ${actual} (expected ${ex.expected})`);
  }
  return results;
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
};

type DbChanges = {
  created: Record<string, Row[]>;
  updated: Record<string, { before: Row; after: Row }[]>;
};

// Diffs the seed against the fake store after the run: rows with a new id
// are "created", seeded rows whose contents changed are "updated". Tables
// with no changes are left out.
export function diffStore(before: Record<string, Row[]>, after: Record<string, Row[]>): DbChanges {
  const changes: DbChanges = { created: {}, updated: {} };
  for (const table of Object.keys(after)) {
    const seedById = new Map((before[table] ?? []).map((r) => [r.id, r]));
    const created = after[table].filter((r) => !seedById.has(r.id));
    const updated = after[table]
      .filter((r) => seedById.has(r.id) && JSON.stringify(seedById.get(r.id)) !== JSON.stringify(r))
      .map((r) => ({ before: seedById.get(r.id)!, after: { ...r } }));
    if (created.length) changes.created[table] = created.map((r) => ({ ...r }));
    if (updated.length) changes.updated[table] = updated;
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

// What one tool-call example produced: the model's reply and tool calls,
// plus the fake DB before (seed) and after (store) the run.
export type ToolCallExecution = {
  reply: string;
  actionsPerformed: string[];
  toolCallLog: ToolCallLogEntry[];
  seed: Record<string, Row[]>;
  store: Record<string, Row[]>;
};

// Runs one example's message through the real runOpenAILoop against a fake
// DB seeded from the example. No grading -- see gradeToolCallExample.
export async function executeToolCallExample(
  openaiKey: string,
  model: string,
  ex: Pick<ToolCallExample, "seed" | "history" | "message">
): Promise<ToolCallExecution> {
  const seed = {
    systems: ex.seed?.systems ?? [],
    tasks: ex.seed?.tasks ?? [],
    expenses: ex.seed?.expenses ?? [],
  };
  const fakeSupabase = createFakeSupabase(seed);
  const homeContext = buildHomeContext(null, seed.systems, seed.tasks, [], 0);
  const systemPrompt = buildSystemPrompt(homeContext);

  const { reply, actionsPerformed, toolCallLog } = await runOpenAILoop(
    openaiKey,
    model,
    systemPrompt,
    [...(ex.history ?? []), { role: "user", content: ex.message }],
    fakeSupabase
  );
  return { reply, actionsPerformed, toolCallLog, seed, store: fakeSupabase._store };
}

// Grades an execution against the example's expected tool, args and
// forbidden tools.
export function gradeToolCallExample(
  ex: Pick<ToolCallExample, "expectedTool" | "expectedArgs" | "forbidTools">,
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
  if (ex.expectedTool === "add_expense") return checkNewRow("expenses", seed, store, ex.expectedArgs, today);
  if (ex.expectedTool === "complete_task") return checkCompleteTask(seed, store, ex.expectedArgs);
  return { pass: true };
}

async function runToolCallSuite(openaiKey: string, model: string, examples: ToolCallExample[]): Promise<ToolCallResult[]> {
  const results: ToolCallResult[] = [];
  const today = todayUTC();
  console.log(`\nRunning ${examples.length} tool-call examples against ${model}...`);

  for (const ex of examples) {
    const execution = await executeToolCallExample(openaiKey, model, ex);
    const { reply, actionsPerformed, toolCallLog, seed } = execution;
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
    });

    const tag = outcome.pass ? "PASS" : "FAIL";
    console.log(`[${tag}] "${ex.message}"`);
    console.log(`       actions: [${actionsPerformed.join(", ")}]${outcome.reason ? ` -- ${outcome.reason}` : ""}`);
    for (const c of toolCallLog.filter((c) => !c.ok)) {
      console.log(`       failed call: ${c.name}(${JSON.stringify(c.input)}) -> ${c.result}`);
    }
  }
  return results;
}

// ---------- main ----------

type Selection = { routing: RoutingExample[]; toolcalls: ToolCallExample[] };

// Non-interactive selection: --suite=routing|toolcalls and/or
// --only=id1,id2 (ids from golden-examples.ts, from either suite).
function selectionFromArgs(): Selection {
  const suiteVal = Deno.args.find((a) => a.startsWith("--suite="))?.split("=")[1];
  const onlyVal = Deno.args.find((a) => a.startsWith("--only="))?.split("=")[1];
  const ids = onlyVal ? new Set(onlyVal.split(",").map((s) => s.trim()).filter(Boolean)) : null;
  const keep = <T extends { id: string }>(xs: T[]) => (ids ? xs.filter((x) => ids.has(x.id)) : xs);
  const sel: Selection = {
    routing: suiteVal === "toolcalls" ? [] : keep(ROUTING_EXAMPLES),
    toolcalls: suiteVal === "routing" ? [] : keep(TOOL_CALL_EXAMPLES),
  };
  if (ids) {
    const known = new Set([...ROUTING_EXAMPLES, ...TOOL_CALL_EXAMPLES].map((x) => x.id));
    const unknown = [...ids].filter((id) => !known.has(id));
    if (unknown.length) console.log(`Unknown example id(s), ignored: ${unknown.join(", ")}`);
  }
  return sel;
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

// Interactive picker, shown when run with no --suite/--only from a terminal.
function selectionFromPrompt(): Selection {
  const R = ROUTING_EXAMPLES.length;
  const T = TOOL_CALL_EXAMPLES.length;
  console.log("\nWhat do you want to run?");
  console.log(`  1) Everything            (${R + T} examples)`);
  console.log(`  2) Routing suite         (${R} examples)`);
  console.log(`  3) Tool-call suite       (${T} examples)`);
  console.log("  4) Pick individual examples");
  const choice = (prompt("Choice [1-4]:", "1") ?? "1").trim();

  if (choice === "2") return { routing: ROUTING_EXAMPLES, toolcalls: [] };
  if (choice === "3") return { routing: [], toolcalls: TOOL_CALL_EXAMPLES };
  if (choice !== "4") return { routing: ROUTING_EXAMPLES, toolcalls: TOOL_CALL_EXAMPLES };

  const all: Array<{ kind: "routing"; ex: RoutingExample } | { kind: "toolcalls"; ex: ToolCallExample }> = [
    ...ROUTING_EXAMPLES.map((ex) => ({ kind: "routing" as const, ex })),
    ...TOOL_CALL_EXAMPLES.map((ex) => ({ kind: "toolcalls" as const, ex })),
  ];
  const width = String(all.length).length;
  console.log("\nRouting:");
  all.forEach((item, i) => {
    if (i === R) console.log("\nTool calls:");
    const msg = item.ex.message.length > 60 ? item.ex.message.slice(0, 57) + "..." : item.ex.message;
    console.log(`  ${String(i + 1).padStart(width)}) ${item.ex.id.padEnd(28)} "${msg}"`);
  });
  const picked = parseNumberList(prompt("\nNumbers to run (e.g. 1,4,10-12):") ?? "", all.length);
  const sel: Selection = { routing: [], toolcalls: [] };
  for (const i of picked) {
    const item = all[i];
    if (item.kind === "routing") sel.routing.push(item.ex);
    else sel.toolcalls.push(item.ex);
  }
  return sel;
}

async function main() {
  const hasSelectionArgs = Deno.args.some((a) => a.startsWith("--suite=") || a.startsWith("--only="));
  const selection = !hasSelectionArgs && Deno.stdin.isTerminal() ? selectionFromPrompt() : selectionFromArgs();
  if (selection.routing.length + selection.toolcalls.length === 0) {
    console.log("Nothing selected -- exiting.");
    return;
  }
  const delayMs = parseDelayArg();
  throttleOpenAIFetch(delayMs);
  if (delayMs > 0) console.log(`Spacing OpenAI requests ${delayMs}ms apart.`);
  const openaiKey = Deno.env.get("OPENAI_API_KEY");
  const toolCallModel = Deno.args.find((a) => a.startsWith("--model="))?.split("=")[1] || SIMPLE_MODEL;

  const report: {
    runAt: string;
    toolCallModel: string;
    routing?: RoutingResult[];
    toolcalls?: ToolCallResult[];
  } = { runAt: new Date().toISOString(), toolCallModel };

  if (selection.routing.length > 0) {
    if (!openaiKey) {
      console.log("\nNo OPENAI_API_KEY set -- skipping routing suite.");
    } else {
      report.routing = await runRoutingSuite(openaiKey, selection.routing);
    }
  }

  if (selection.toolcalls.length > 0) {
    if (!openaiKey) {
      console.log("\nNo OPENAI_API_KEY set -- skipping tool-call suite.");
    } else {
      report.toolcalls = await runToolCallSuite(openaiKey, toolCallModel, selection.toolcalls);
    }
  }

  console.log("\n" + "-".repeat(50));
  let totalPass = 0;
  let totalCount = 0;
  if (report.routing) {
    const pass = report.routing.filter((r) => r.pass).length;
    console.log(`Routing accuracy:   ${pass}/${report.routing.length} (${Math.round((100 * pass) / report.routing.length)}%)`);
    totalPass += pass;
    totalCount += report.routing.length;
  }
  if (report.toolcalls) {
    const pass = report.toolcalls.filter((r) => r.pass).length;
    console.log(`Tool-call accuracy:  ${pass}/${report.toolcalls.length} (${Math.round((100 * pass) / report.toolcalls.length)}%)`);
    totalPass += pass;
    totalCount += report.toolcalls.length;
  }
  if (totalCount > 0) {
    console.log(`Overall: ${totalPass}/${totalCount} passed`);
  } else {
    console.log("No suites ran -- set OPENAI_API_KEY in eval/.env");
  }

  if (totalCount > 0) {
    const stamp = new Date().toISOString().replace(/[:.]/g, "-");
    const outPath = `./results/${stamp}.json`;
    await Deno.writeTextFile(outPath, JSON.stringify(report, null, 2));
    console.log(`Full details written to ${outPath}`);
  }

  if (totalCount > 0 && totalPass < totalCount) {
    Deno.exit(1);
  }
}

// Only when run directly, so other scripts can import the helpers above.
if (import.meta.main) await main();
