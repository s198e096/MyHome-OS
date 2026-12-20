// Talks to the OpenAI platform API (Responses API), the only LLM provider
// this function uses: runOpenAILoop, the tool-calling loop, always run with
// MODEL. The Responses API, not Chat Completions, because OpenAI's current
// models document tool calling as Responses-only.

import { executeTool, OPENAI_TOOLS, type ToolContext } from "./tools.ts";

// Caps how many times this function will round-trip to the model within one
// request to execute tool calls, so a model stuck repeatedly calling tools
// can't loop forever (and run up the bill) — it just falls back to
// whatever text it has after this many rounds.
const MAX_TOOL_ROUNDS = 5;

const OPENAI_API_URL = "https://api.openai.com/v1/responses";
// The one model every request uses. OpenAI's recommended replacement for
// gpt-5-mini, which was shut down 2026-12-11 — check
// https://developers.openai.com/api/docs/deprecations when bumping.
export const MODEL = "gpt-6.1-terra";

// Reasoning tokens count against max_output_tokens, so a budget sized only
// for the visible answer can be used up by reasoning first, leaving an
// empty reply (status: "incomplete"). This leaves room for both.
const LOOP_MAX_TOKENS = 4096;

// deno-lint-ignore no-explicit-any
async function callResponses(openaiKey: string, body: Record<string, unknown>): Promise<any> {
  const resp = await fetch(OPENAI_API_URL, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${openaiKey}` },
    body: JSON.stringify(body),
  });
  if (!resp.ok) throw new Error(`OpenAI API error (${body.model}): ${await resp.text()}`);
  const data = await resp.json();
  if (data.status === "incomplete") {
    console.log(`OpenAI response incomplete (${body.model}):`, JSON.stringify(data.incomplete_details));
  }
  return data;
}

// The visible text of a Responses API result: every output_text part of
// every message item (the REST API has no output_text shortcut; that's an
// SDK convenience).
// deno-lint-ignore no-explicit-any
function outputText(data: any): string {
  // deno-lint-ignore no-explicit-any
  return (data.output || [])
    // deno-lint-ignore no-explicit-any
    .filter((item: any) => item.type === "message")
    // deno-lint-ignore no-explicit-any
    .flatMap((item: any) => item.content || [])
    // deno-lint-ignore no-explicit-any
    .filter((part: any) => part.type === "output_text")
    // deno-lint-ignore no-explicit-any
    .map((part: any) => part.text)
    .join("");
}

// Every tool call the model made, successful or not, in order. actionsPerformed
// only lists the successful ones (that's what the app shows); this is for
// the eval report, so a failed call (e.g. an invalid category) is visible.
export type ToolCallLogEntry = {
  round: number;
  name: string;
  input: Record<string, unknown>;
  ok: boolean;
  result: string;
};

// Tokens one runOpenAILoop call used, summed over all its rounds (from each
// Responses API result's `usage`). cachedInput is part of input, reasoning
// part of output; total is input + output.
export type TokenUsage = { input: number; cachedInput: number; output: number; reasoning: number; total: number; rounds: number };

// Up to MAX_TOOL_ROUNDS round-trips that execute the requested tools and
// feed their results back; on the last round, any further tool calls are
// logged but not executed and whatever text the model gave is returned, so
// `reply` is never left empty just because the model still wanted one more
// tool call at the cap. Throws on anything unexpected (bad HTTP status,
// unparseable tool-call arguments) rather than returning a degraded reply.
// `model` is echoed back so the caller can log and report which model
// answered (the evals can pass another one with --model). `toolContext`
// carries what the tools need beyond their arguments: the photos the user
// attached in this conversation, the only files the tools may attach.
export async function runOpenAILoop(
  openaiKey: string,
  model: string,
  systemPrompt: string,
  initialMessages: Record<string, unknown>[],
  // deno-lint-ignore no-explicit-any
  supabaseAuthed: any,
  toolContext: ToolContext = { attachedPhotoUrls: [] }
): Promise<{ reply: string; actionsPerformed: string[]; toolCallLog: ToolCallLogEntry[]; model: string; usage: TokenUsage }> {
  // The whole conversation so far as Responses API input items: the chat
  // messages, then each round's output items (reasoning, function_call…)
  // followed by the function_call_output items answering them.
  // deno-lint-ignore no-explicit-any
  let input: any[] = [...initialMessages];
  const actionsPerformed: string[] = [];
  const toolCallLog: ToolCallLogEntry[] = [];
  let reply = "";
  const usage: TokenUsage = { input: 0, cachedInput: 0, output: 0, reasoning: 0, total: 0, rounds: 0 };

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const data = await callResponses(openaiKey, {
      model,
      max_output_tokens: LOOP_MAX_TOKENS,
      instructions: systemPrompt,
      input,
      tools: OPENAI_TOOLS,
    });
    console.log(`runOpenAILoop [${model}] round ${round}: usage:`, JSON.stringify(data.usage));
    usage.input += data.usage?.input_tokens ?? 0;
    usage.cachedInput += data.usage?.input_tokens_details?.cached_tokens ?? 0;
    usage.output += data.usage?.output_tokens ?? 0;
    usage.reasoning += data.usage?.output_tokens_details?.reasoning_tokens ?? 0;
    usage.total += data.usage?.total_tokens ?? 0;
    usage.rounds += 1;
    const output = data.output || [];
    // deno-lint-ignore no-explicit-any
    const toolCalls: any[] = output.filter((item: any) => item.type === "function_call");
    console.log(`runOpenAILoop [${model}] round ${round}: tool calls:`, JSON.stringify(toolCalls.map((c) => ({ name: c.name, arguments: c.arguments }))));

    if (toolCalls.length === 0 || round === MAX_TOOL_ROUNDS) {
      for (const call of toolCalls) {
        let args: Record<string, unknown> = {};
        try { args = JSON.parse(call.arguments || "{}"); } catch { /* logged as-is below */ }
        toolCallLog.push({ round, name: call.name, input: args, ok: false, result: "not executed: tool round limit reached" });
      }
      reply = outputText(data) || "I couldn't come up with a response to that — try rephrasing?";
      break;
    }

    input = [...input, ...output];
    for (const call of toolCalls) {
      const args = JSON.parse(call.arguments || "{}");
      const result = await executeTool(call.name, args, supabaseAuthed, toolContext);
      if (result.ok) actionsPerformed.push(call.name);
      toolCallLog.push({ round, name: call.name, input: args, ok: result.ok, result: result.message });
      input.push({ type: "function_call_output", call_id: call.call_id, output: result.message });
    }
  }

  return { reply, actionsPerformed, toolCallLog, model, usage };
}
