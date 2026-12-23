// Runs the same tool-call evals as run.ts, but through TraceRoot's evaluate(), so each
// run (cases, outputs, pass/fail scores) is recorded in TraceRoot cloud and
// can be compared run-to-run there. The task and grading logic come from
// run.ts, so both runners always agree on what passes.
//
// Before each run, evaluate() publishes the dataset's current content as a
// new version if it changed (see datasets.ts), and pins the run to it.
//
// Needs OPENAI_API_KEY and TRACEROOT_API_KEY in eval/.env.
//
// Usage (from this eval/ directory):
//   deno run --allow-net --allow-env --allow-read --allow-write --env-file=.env run-traceroot.ts
//     --only=id1,id2               specific example ids
//     --model=<id>                 tool-call model (default: MODEL)
//     --concurrency=<n>            cases run in parallel (default: 1)
//     --delay-ms=<n>               space OpenAI requests out (for 429s)
//     --local                      run without reporting to TraceRoot

import { evaluate, scorer } from "npm:@traceroot-ai/traceroot@0.8.3";
import { MODEL } from "../llm.ts";
import {
  diffStore,
  executeToolCallExample,
  gradeToolCallExample,
  parseDelayArg,
  throttleOpenAIFetch,
  todayUTC,
  type ToolCallExecution,
} from "./run.ts";
import { buildToolCallDataset, deserializeArgs, type ToolCallExpected, type ToolCallInput } from "./datasets.ts";

const arg = (name: string) => Deno.args.find((a) => a.startsWith(`--${name}=`))?.split("=")[1];
const only = arg("only") ? new Set(arg("only")!.split(",").map((s) => s.trim()).filter(Boolean)) : null;
const model = arg("model") || MODEL;
const maxConcurrency = Math.max(1, Number(arg("concurrency")) || 1);
const local = Deno.args.includes("--local");

const openaiKey = Deno.env.get("OPENAI_API_KEY");
if (!openaiKey) {
  console.error("No OPENAI_API_KEY set -- put it in eval/.env");
  Deno.exit(1);
}
if (!local && !Deno.env.get("TRACEROOT_API_KEY")) {
  console.error("No TRACEROOT_API_KEY set -- put it in eval/.env, or pass --local");
  Deno.exit(1);
}
throttleOpenAIFetch(parseDelayArg());

// A run publishes the whole dataset, then only runs the selected cases.
const select = only ? (c: { id?: string }) => only.has(c.id ?? "") : undefined;
const common = { maxConcurrency, local, select, candidateVersion: model, metadata: { model } };

const today = todayUTC();
const correctTool = scorer(
  ({ output, expected }) => {
    const run = output as ToolCallExecution;
    const exp = expected as ToolCallExpected;
    const outcome = gradeToolCallExample(
      {
        expectedTool: exp.tool,
        expectedArgs: deserializeArgs(exp.args),
        forbidTools: exp.forbidTools,
        expectReceiptOnNewExpense: exp.expectReceiptOnNewExpense,
      },
      run,
      today,
    );
    return { name: "correct_tool_call", value: outcome.pass, comment: outcome.reason ?? null };
  },
  { name: "correct_tool_call", valueType: "boolean", direction: "higher_is_better" },
);
// Token use per case, as lower-is-better numbers next to pass/fail, so
// TraceRoot shows each case's count and the run's average, and can compare
// them run to run.
const tokenScorer = (name: string, pick: (u: ToolCallExecution["usage"]) => number) =>
  scorer(
    ({ output }) => ({ name, value: pick((output as ToolCallExecution).usage) }),
    { name, valueType: "numeric", direction: "lower_is_better" },
  );
const tokenScorers = [
  tokenScorer("total_tokens", (u) => u.total),
  tokenScorer("input_tokens", (u) => u.input),
  tokenScorer("cached_input_tokens", (u) => u.cachedInput),
  tokenScorer("output_tokens", (u) => u.output),
  tokenScorer("reasoning_tokens", (u) => u.reasoning),
];
const result = await evaluate({
  name: "ask-assistant tool calls",
  dataset: buildToolCallDataset(),
  task: async (input) => {
    const run = await executeToolCallExample(openaiKey, model, input as ToolCallInput);
    // The scorer needs seed/store; dbChanges is the readable version for the dashboard.
    return { ...run, dbChanges: diffStore(run.seed, run.store) };
  },
  scorers: [correctTool, ...tokenScorers],
  ...common,
});
console.log(result.summary());
if (result.uploadState?.dashboardUrl) console.log(`View in TraceRoot: ${result.uploadState.dashboardUrl}`);
const failed = result.itemResults.filter((r) => !r.scores?.some((s) => s.name === "correct_tool_call" && s.value === true)).length;

if (failed > 0) Deno.exit(1);
