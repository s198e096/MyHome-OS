// Eval runner for the ask-assistant edge function. Imports the REAL
// production logic from ../llm.ts and ../home-context.ts (classifyComplexity,
// runClaudeLoop, buildHomeContext, buildSystemPrompt) so this suite can never
// silently drift from what's actually deployed. These modules have no
// Deno.serve of their own -- only ../index.ts does, and this runner never
// imports that -- so there's nothing to guard against starting a server.
//
// Two suites, run against real APIs (no mocking of Anthropic/OpenRouter --
// that's the whole point):
//
//   routing    - classifyComplexity's simple/complex labels vs ROUTING_EXAMPLES.
//                Needs OPENROUTER_API_KEY.
//   toolcalls  - full runClaudeLoop against an in-memory fake Supabase client
//                (see fake-supabase.ts), checked against TOOL_CALL_EXAMPLES'
//                expected tool + resulting DB state. Needs ANTHROPIC_API_KEY.
//
// Usage (from this eval/ directory):
//   deno run --allow-net --allow-env --env-file=.env run.ts
//   deno run --allow-net --allow-env --env-file=.env run.ts --suite=routing
//   deno run --allow-net --allow-env --env-file=.env run.ts --suite=toolcalls
//
// Put ANTHROPIC_API_KEY=... and OPENROUTER_API_KEY=... in eval/.env (already
// covered by the repo's blanket ".env*" gitignore rule, so it's never
// committed). OPENROUTER_API_KEY is optional -- the routing suite just skips
// itself with a warning if it's missing.
//
// Every run writes full per-example detail to eval/results/<timestamp>.json,
// in addition to the console summary.

import { classifyComplexity, runClaudeLoop, runOpenRouterLoop } from "../llm.ts";
import { buildHomeContext, buildSystemPrompt } from "../home-context.ts";
import { createFakeSupabase, type Row } from "./fake-supabase.ts";
import { ROUTING_EXAMPLES, TOOL_CALL_EXAMPLES, type ToolCallExample } from "./golden-examples.ts";

function todayUTC(): string {
  return new Date().toISOString().slice(0, 10);
}

// ---------- routing suite ----------

type RoutingResult = { id: string; message: string; expected: string; actual: string; pass: boolean };

async function runRoutingSuite(openrouterKey: string): Promise<RoutingResult[]> {
  const results: RoutingResult[] = [];
  console.log(`\nRunning ${ROUTING_EXAMPLES.length} routing examples...`);
  for (const ex of ROUTING_EXAMPLES) {
    const actual = await classifyComplexity(openrouterKey, ex.message);
    const pass = actual === ex.expected;
    results.push({ id: ex.id, message: ex.message, expected: ex.expected, actual, pass });
    const tag = pass ? "PASS" : "FAIL";
    console.log(`[${tag}] "${ex.message}" -> ${actual} (expected ${ex.expected})`);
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
  pass: boolean;
  reason?: string;
  reply: string;
};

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

async function runToolCallSuite(openrouterKey: string): Promise<ToolCallResult[]> {
  const results: ToolCallResult[] = [];
  const today = todayUTC();
  console.log(`\nRunning ${TOOL_CALL_EXAMPLES.length} tool-call examples...`);

  for (const ex of TOOL_CALL_EXAMPLES) {
    const seed = {
      systems: ex.seed?.systems ?? [],
      tasks: ex.seed?.tasks ?? [],
      expenses: ex.seed?.expenses ?? [],
    };
    const fakeSupabase = createFakeSupabase(seed);
    const homeContext = buildHomeContext(null, seed.systems, seed.tasks, [], 0);
    const systemPrompt = buildSystemPrompt(homeContext);

    const { reply, actionsPerformed } = await runOpenRouterLoop(
      openrouterKey,
      systemPrompt,
      [{ role: "user", content: ex.message }],
      fakeSupabase
    );

    let outcome: { pass: boolean; reason?: string };
    if (ex.expectedTool === null) {
      outcome = actionsPerformed.length === 0
        ? { pass: true }
        : { pass: false, reason: `expected no tool call, got: ${actionsPerformed.join(", ")}` };
    } else if (!actionsPerformed.includes(ex.expectedTool)) {
      outcome = {
        pass: false,
        reason: `expected tool "${ex.expectedTool}", actions performed: ${actionsPerformed.join(", ") || "(none)"}`,
      };
    } else if (ex.expectedTool === "add_system") {
      outcome = checkNewRow("systems", seed, fakeSupabase._store, ex.expectedArgs, today);
    } else if (ex.expectedTool === "add_task") {
      outcome = checkNewRow("tasks", seed, fakeSupabase._store, ex.expectedArgs, today);
    } else if (ex.expectedTool === "add_expense") {
      outcome = checkNewRow("expenses", seed, fakeSupabase._store, ex.expectedArgs, today);
    } else if (ex.expectedTool === "complete_task") {
      outcome = checkCompleteTask(seed, fakeSupabase._store, ex.expectedArgs);
    } else {
      outcome = { pass: true };
    }

    results.push({
      id: ex.id,
      description: ex.description,
      message: ex.message,
      expectedTool: ex.expectedTool,
      actionsPerformed,
      pass: outcome.pass,
      reason: outcome.reason,
      reply,
    });

    const tag = outcome.pass ? "PASS" : "FAIL";
    console.log(`[${tag}] "${ex.message}"`);
    console.log(`       actions: [${actionsPerformed.join(", ")}]${outcome.reason ? ` -- ${outcome.reason}` : ""}`);
  }
  return results;
}

// ---------- main ----------

function parseSuiteArg(): "all" | "routing" | "toolcalls" {
  const arg = Deno.args.find((a) => a.startsWith("--suite="));
  const val = arg?.split("=")[1];
  if (val === "routing" || val === "toolcalls") return val;
  return "all";
}

async function main() {
  const suite = parseSuiteArg();
  const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
  const openrouterKey = Deno.env.get("OPENROUTER_API_KEY");

  const report: {
    runAt: string;
    routing?: RoutingResult[];
    toolcalls?: ToolCallResult[];
  } = { runAt: new Date().toISOString() };

  if (suite === "all" || suite === "routing") {
    if (!openrouterKey) {
      console.log("\nNo OPENROUTER_API_KEY set -- skipping routing suite.");
    } else {
      report.routing = await runRoutingSuite(openrouterKey);
    }
  }

  if (suite === "all" || suite === "toolcalls") {
    if (!openrouterKey) {
      console.log("\nNo OPENROUTER_API_KEY set -- skipping tool-call suite.");
    } else {
      report.toolcalls = await runToolCallSuite(openrouterKey);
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
    console.log("No suites ran -- set ANTHROPIC_API_KEY and/or OPENROUTER_API_KEY in eval/.env");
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

await main();
