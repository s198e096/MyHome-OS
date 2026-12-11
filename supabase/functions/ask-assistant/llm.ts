// Talks to the two LLM providers this function can route a request to:
// classifyComplexity (the cheap router) and the two tool-calling loops,
// Claude's and OpenRouter's free-model equivalent.

import { executeTool, OPENROUTER_TOOLS, TOOLS } from "./tools.ts";

// Caps how many times this function will round-trip to the model within one
// request to execute tool calls, so a model stuck repeatedly calling tools
// can't loop forever (and run up the bill) — it just falls back to
// whatever text it has after this many rounds.
const MAX_TOOL_ROUNDS = 5;

const OPENROUTER_API_URL = "https://openrouter.ai/api/v1/chat/completions";
// NOTE: verify this id is still live and still free at
// https://openrouter.ai/models?max_price=0 before relying on it — OpenRouter's
// free-model catalog changes over time, and a retired id just makes every
// "simple" request fall back to Claude (safe, but defeats the cost saving).
const OPENROUTER_FREE_MODEL = "nvidia/nemotron-3.5-super-vl:free";

// A cheap, free-model classification of the user's latest message: "simple"
// (directly answerable by one of the tools above — adding/listing/
// completing a system, task, or expense, with clear details — the kind of
// thing that doesn't need Claude-level reasoning) vs. "complex" (anything
// needing analysis, comparison, recommendations, or multi-step reasoning
// over the data, or anything ambiguous). Defaults to "complex" on any
// failure, since that just routes to the normal Claude path — never to a
// worse outcome.
export async function classifyComplexity(openrouterKey: string, latestUserMessage: string): Promise<"simple" | "complex"> {
  try {
    const resp = await fetch(OPENROUTER_API_URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${openrouterKey}` },
      body: JSON.stringify({
        model: OPENROUTER_FREE_MODEL,
        max_tokens: 40,
        // This model reasons internally by default, and reasoning tokens
        // count against max_tokens — confirmed in testing: the budget got
        // fully consumed by reasoning before any actual word came out
        // (finish_reason: "length", content: null). A one-word
        // classification needs no reasoning at all, so turn it off.
        reasoning: { effort: "none" },
        messages: [
          {
            role: "system",
            content:
              'Classify the user\'s message as exactly one word: "simple" if it is a direct, clear request to do ONE of: add/log/register a system, add/schedule a maintenance task, mark/complete a task as done, log an expense/cost, or list/show their existing systems or tasks as-is (no comparison or analysis of them). This includes casual phrasing that implies the action rather than stating it as a command -- e.g. "I just got a new fridge" implies adding a system, and "I fixed the garage door last week" implies completing a task, just as much as "add my fridge" or "mark the garage door task done" would. Reply "complex" for anything else at all: questions that need analysis, comparisons, recommendations, general advice, multi-step requests, or anything ambiguous or missing details.\n\nExamples:\n"Just picked up a new water heater" -> simple\n"Took care of the roof leak yesterday" -> simple\n"Set a reminder to inspect the chimney every year" -> simple\n"Is my HVAC too old to be efficient?" -> complex\n"What could be wrong with my dishwasher?" -> complex\n\nReply with only that one word, nothing else — no preamble, no explanation, no punctuation.',
          },
          { role: "user", content: latestUserMessage },
        ],
      }),
    });
    if (!resp.ok) {
      console.log("classifyComplexity: OpenRouter error response:", await resp.text());
      return "complex";
    }
    const data = await resp.json();
    console.log("classifyComplexity: full choice:", JSON.stringify(data.choices?.[0]));
    const label = String(data.choices?.[0]?.message?.content || "").trim().toLowerCase();
    console.log("classifyComplexity: raw model output:", JSON.stringify(label));
    // Tolerant of a chatty answer that ignores "only that one word" (e.g.
    // "This is simple because...") — take whichever of the two words the
    // model actually said first, rather than requiring it to be the very
    // first characters of the reply.
    const simpleAt = label.indexOf("simple");
    const complexAt = label.indexOf("complex");
    if (simpleAt === -1) return "complex";
    if (complexAt === -1) return "simple";
    return simpleAt < complexAt ? "simple" : "complex";
  } catch {
    return "complex";
  }
}

// Up to MAX_TOOL_ROUNDS round-trips that execute a requested tool and feed
// its result back, plus one final call forced to stop there and return
// whatever text it has — so `reply` is never left empty just because the
// model still wanted one more tool call right at the cap.
export async function runClaudeLoop(
  anthropicKey: string,
  systemPrompt: string,
  initialMessages: Record<string, unknown>[],
  // deno-lint-ignore no-explicit-any
  supabaseAuthed: any
): Promise<{ reply: string; actionsPerformed: string[] }> {
  // deno-lint-ignore no-explicit-any
  let conversationMessages: any[] = initialMessages;
  const actionsPerformed: string[] = [];
  let reply = "";

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const resp = await fetch("https://api.anthropic.com/v1/messages", {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-api-key": anthropicKey,
        "anthropic-version": "2023-06-01",
      },
      body: JSON.stringify({
        model: "claude-sonnet-5",
        max_tokens: 1024,
        system: [{ type: "text", text: systemPrompt, cache_control: { type: "ephemeral" } }],
        messages: conversationMessages,
        tools: TOOLS,
      }),
    });
    if (!resp.ok) throw new Error(`Anthropic API error: ${await resp.text()}`);
    const data = await resp.json();
    console.log("cache stats:", data.usage);

    // deno-lint-ignore no-explicit-any
    const toolUseBlocks = (data.content || []).filter((c: any) => c.type === "tool_use");
    if (data.stop_reason !== "tool_use" || toolUseBlocks.length === 0 || round === MAX_TOOL_ROUNDS) {
      // deno-lint-ignore no-explicit-any
      const textBlock = (data.content || []).find((c: any) => c.type === "text");
      reply = textBlock?.text || "I couldn't come up with a response to that — try rephrasing?";
      break;
    }

    // Echo back Claude's own full turn (text + tool_use blocks together,
    // exactly as received) before appending the results it's waiting on.
    conversationMessages = [...conversationMessages, { role: "assistant", content: data.content }];
    const toolResults = [];
    for (const block of toolUseBlocks) {
      const result = await executeTool(block.name, block.input, supabaseAuthed);
      if (result.ok) actionsPerformed.push(block.name);
      toolResults.push({ type: "tool_result", tool_use_id: block.id, content: result.message, is_error: !result.ok });
    }
    conversationMessages = [...conversationMessages, { role: "user", content: toolResults }];
  }

  return { reply, actionsPerformed };
}

// Same round-trip shape as runClaudeLoop, but against OpenRouter's
// OpenAI-compatible endpoint for the free model. Throws on anything
// unexpected (bad HTTP status, missing message, unparseable tool-call
// arguments) rather than returning a degraded reply — the caller catches
// that and falls back to runClaudeLoop instead.
export async function runOpenRouterLoop(
  openrouterKey: string,
  systemPrompt: string,
  initialMessages: Record<string, unknown>[],
  // deno-lint-ignore no-explicit-any
  supabaseAuthed: any
): Promise<{ reply: string; actionsPerformed: string[] }> {
  // deno-lint-ignore no-explicit-any
  let conversationMessages: any[] = [{ role: "system", content: systemPrompt }, ...initialMessages];
  const actionsPerformed: string[] = [];
  let reply = "";

  for (let round = 0; round <= MAX_TOOL_ROUNDS; round++) {
    const resp = await fetch(OPENROUTER_API_URL, {
      method: "POST",
      headers: { "content-type": "application/json", authorization: `Bearer ${openrouterKey}` },
      body: JSON.stringify({
        model: OPENROUTER_FREE_MODEL,
        max_tokens: 1024,
        // Same fix as classifyComplexity: this model reasons internally by
        // default and reasoning tokens count against max_tokens, which can
        // burn the whole budget before ever emitting a tool call or reply
        // (finish_reason: "length", empty content/tool_calls). A "simple"
        // request (the only kind routed here) doesn't need reasoning.
        reasoning: { effort: "none" },
        messages: conversationMessages,
        tools: OPENROUTER_TOOLS,
      }),
    });
    if (!resp.ok) throw new Error(`OpenRouter API error: ${await resp.text()}`);
    const data = await resp.json();
    console.log("runOpenRouterLoop: full choice:", JSON.stringify(data.choices?.[0]));
    const message = data.choices?.[0]?.message;
    if (!message) throw new Error("OpenRouter returned no message");

    // deno-lint-ignore no-explicit-any
    const toolCalls: any[] = message.tool_calls || [];
    if (toolCalls.length === 0 || round === MAX_TOOL_ROUNDS) {
      reply = message.content || "I couldn't come up with a response to that — try rephrasing?";
      break;
    }

    conversationMessages = [...conversationMessages, message];
    for (const call of toolCalls) {
      const input = JSON.parse(call.function.arguments || "{}");
      const result = await executeTool(call.function.name, input, supabaseAuthed);
      if (result.ok) actionsPerformed.push(call.function.name);
      conversationMessages.push({ role: "tool", tool_call_id: call.id, content: result.message });
    }
  }

  return { reply, actionsPerformed };
}
