// Talks to the OpenAI platform API (Responses API), the only LLM provider
// this function uses: classifyComplexity (the cheap router) and
// runOpenAILoop, the tool-calling loop, run with SIMPLE_MODEL or
// COMPLEX_MODEL depending on that classification. The Responses API, not
// Chat Completions, because OpenAI's current models document tool calling
// as Responses-only.

import { executeTool, OPENAI_TOOLS } from "./tools.ts";

// Caps how many times this function will round-trip to the model within one
// request to execute tool calls, so a model stuck repeatedly calling tools
// can't loop forever (and run up the bill) — it just falls back to
// whatever text it has after this many rounds.
const MAX_TOOL_ROUNDS = 5;

const OPENAI_API_URL = "https://api.openai.com/v1/responses";
// Classifier and "simple" requests (one clear tool action). OpenAI's
// recommended replacement for gpt-5-mini, which was shut down 2026-12-11 —
// check https://developers.openai.com/api/docs/deprecations when bumping.
export const SIMPLE_MODEL = "gpt-6.1-terra";
// Everything else: analysis, advice, multi-step or ambiguous requests.
export const COMPLEX_MODEL = "gpt-6.2-sol";

// Reasoning tokens count against max_output_tokens, so a budget sized only
// for the visible answer can be used up by reasoning first, leaving an
// empty reply (status: "incomplete"). These leave room for both.
const CLASSIFY_MAX_TOKENS = 256;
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

const CLASSIFY_INSTRUCTIONS =
  'Classify the user\'s message as exactly one word: "simple" if it is a direct, clear request to do ONE of: add/log/register a system, add/schedule a maintenance task, mark/complete a task as done, log an expense/cost, or list/show their existing systems or tasks as-is (no comparison or analysis of them). This includes casual phrasing that implies the action rather than stating it as a command -- e.g. "I just got a new fridge" implies adding a system, and "I fixed the garage door last week" implies completing a task, just as much as "add my fridge" or "mark the garage door task done" would. Reply "complex" for anything else at all: questions that need analysis, comparisons, recommendations, general advice, multi-step requests, or anything ambiguous or missing details.\n\nExamples:\n"Just picked up a new water heater" -> simple\n"Took care of the roof leak yesterday" -> simple\n"Set a reminder to inspect the chimney every year" -> simple\n"Is my HVAC too old to be efficient?" -> complex\n"What could be wrong with my dishwasher?" -> complex\n\nSometimes you are also shown the assistant\'s previous message for context. Classify only the user\'s reply, judging it by what it actually asks for once that context is taken into account:\n- A confirmation ("yes", "sure", "go ahead", "do it") of a simple action the assistant offered -> simple.\n- A refusal or correction that switches to a different simple action -> still simple: a different system or appliance, a different task or due date, a different amount, or a short answer to the assistant\'s clarifying question (e.g. "no, the dryer", "no, make it every 6 months", "not that one, the upstairs unit", "it\'s the water heater").\n- A plain "no", "never mind" or "that\'s all" that asks for nothing new -> simple.\n- A confirmation of something that needs analysis or advice (e.g. the assistant offered to compare options or explain a problem), or a reply that moves on to such a question -> complex.\n\nContext examples:\nAssistant: "Want me to add a yearly task to flush the water heater?" User: "yes" -> simple\nAssistant: "Should I add the Carrier furnace in the basement?" User: "no, it\'s the AC unit outside" -> simple\nAssistant: "Want me to set that reminder every 3 months?" User: "no, every 6 months" -> simple\nAssistant: "Should I mark the gutter cleaning as done?" User: "no, I did the dryer vent instead" -> simple\nAssistant: "Want me to walk through repair vs. replace for your HVAC?" User: "yes please" -> complex\nAssistant: "Should I log that $200 repair?" User: "no, but why does it keep breaking?" -> complex\n\nReply with only that one word, nothing else — no preamble, no explanation, no punctuation.';

// A cheap SIMPLE_MODEL classification of the user's latest message: "simple"
// (directly answerable by one of the tools — adding/listing/completing a
// system, task, or expense, with clear details — the kind of thing that
// doesn't need the bigger model's reasoning) vs. "complex" (anything
// needing analysis, comparison, recommendations, or multi-step reasoning
// over the data, or anything ambiguous). Throws on an API error; use
// classifyComplexity in production, which treats that as "complex".
//
// previousAssistantMessage is the assistant's last turn, if any. Without it a
// short reply like "yes" or "no, add the dryer instead" can't be judged:
// what makes it simple or complex is what it agrees to or asks for instead.
// Only its tail is sent, since a follow-up question sits at the end and an
// earlier long analysis would just cost tokens.
const PREVIOUS_ASSISTANT_CHARS = 800;

export async function classifyComplexityStrict(
  openaiKey: string,
  latestUserMessage: string,
  previousAssistantMessage = ""
): Promise<"simple" | "complex"> {
  const previous = previousAssistantMessage.trim();
  const userContent = previous
    ? `Assistant's previous message (context only, do not classify it):\n"""\n${previous.length > PREVIOUS_ASSISTANT_CHARS ? `…${previous.slice(-PREVIOUS_ASSISTANT_CHARS)}` : previous}\n"""\n\nUser's reply to classify:\n"""\n${latestUserMessage}\n"""`
    : latestUserMessage;
  const data = await callResponses(openaiKey, {
    model: SIMPLE_MODEL,
    max_output_tokens: CLASSIFY_MAX_TOKENS,
    // A one-word classification needs no reasoning.
    reasoning: { effort: "none" },
    instructions: CLASSIFY_INSTRUCTIONS,
    input: [{ role: "user", content: userContent }],
  });
  const label = outputText(data).trim().toLowerCase();
  console.log(`classifyComplexity [${SIMPLE_MODEL}]: raw model output:`, JSON.stringify(label));
  // Tolerant of a chatty answer that ignores "only that one word" (e.g.
  // "This is simple because...") — take whichever of the two words the
  // model actually said first, rather than requiring it to be the very
  // first characters of the reply.
  const simpleAt = label.indexOf("simple");
  const complexAt = label.indexOf("complex");
  if (simpleAt === -1) return "complex";
  if (complexAt === -1) return "simple";
  return simpleAt < complexAt ? "simple" : "complex";
}

// Production wrapper: any failure routes to COMPLEX_MODEL, never to a worse
// outcome.
export async function classifyComplexity(
  openaiKey: string,
  latestUserMessage: string,
  previousAssistantMessage = ""
): Promise<"simple" | "complex"> {
  try {
    return await classifyComplexityStrict(openaiKey, latestUserMessage, previousAssistantMessage);
  } catch (err) {
    console.log("classifyComplexity failed, treating as complex:", err instanceof Error ? err.message : err);
    return "complex";
  }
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

// Up to MAX_TOOL_ROUNDS round-trips that execute the requested tools and
// feed their results back; on the last round, any further tool calls are
// logged but not executed and whatever text the model gave is returned, so
// `reply` is never left empty just because the model still wanted one more
// tool call at the cap. Throws on anything unexpected (bad HTTP status,
// unparseable tool-call arguments) rather than returning a degraded reply.
// `model` is echoed back so the caller can log and report which model
// answered.
export async function runOpenAILoop(
  openaiKey: string,
  model: string,
  systemPrompt: string,
  initialMessages: Record<string, unknown>[],
  // deno-lint-ignore no-explicit-any
  supabaseAuthed: any
): Promise<{ reply: string; actionsPerformed: string[]; toolCallLog: ToolCallLogEntry[]; model: string }> {
  // The whole conversation so far as Responses API input items: the chat
  // messages, then each round's output items (reasoning, function_call…)
  // followed by the function_call_output items answering them.
  // deno-lint-ignore no-explicit-any
  let input: any[] = [...initialMessages];
  const actionsPerformed: string[] = [];
  const toolCallLog: ToolCallLogEntry[] = [];
  let reply = "";

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const data = await callResponses(openaiKey, {
      model,
      max_output_tokens: LOOP_MAX_TOKENS,
      instructions: systemPrompt,
      input,
      tools: OPENAI_TOOLS,
    });
    console.log(`runOpenAILoop [${model}] round ${round}: usage:`, JSON.stringify(data.usage));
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
      const result = await executeTool(call.name, args, supabaseAuthed);
      if (result.ok) actionsPerformed.push(call.name);
      toolCallLog.push({ round, name: call.name, input: args, ok: result.ok, result: result.message });
      input.push({ type: "function_call_output", call_id: call.call_id, output: result.message });
    }
  }

  return { reply, actionsPerformed, toolCallLog, model };
}
