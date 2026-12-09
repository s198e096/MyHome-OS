// Powers the "Ask Anything" button on Home: a conversational assistant that
// answers questions grounded in the user's actual home data (their systems,
// property details, and upcoming tasks), using the same Claude API already
// used for the system-label photo scan. Deploy via the Supabase dashboard
// (Edge Functions -> Deploy a new function) or
// `supabase functions deploy ask-assistant`.
// Requires the ANTHROPIC_API_KEY secret to be set on the project.
//
// Cost-saving routing: a quick classification call decides whether the
// request is "simple" (directly answerable by one of the tools below — add/
// list a system or task, complete a task, log an expense) or "complex"
// (anything needing real reasoning over the home data). Simple requests go
// to a free OpenRouter model instead of Claude; complex ones go straight to
// Claude. If OPENROUTER_API_KEY isn't set, or the OpenRouter call fails or
// returns something unusable, this always falls back to the normal Claude
// path — so OpenRouter is an optional cost optimization, never a dependency.
// See runOpenRouterLoop below for the free-model id, which needs occasional
// verification since OpenRouter's free catalog changes over time.
//
// "Enforce JWT Verification" must be turned OFF for this function, since
// Supabase's gateway checks the JWT on the CORS preflight (OPTIONS) request
// too, and browsers never send auth headers on preflight - that check would
// reject the preflight before this code ever runs. Instead, the caller's
// identity is verified manually below using the SUPABASE_URL /
// SUPABASE_ANON_KEY that Supabase automatically injects into every function.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

const MAX_MESSAGES = 20;
// Caps how many times this function will round-trip to Claude within one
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

// Mirrors CATEGORY_META's keys in mobile/src/lib/constants.js (minus the
// bare "hvac" parent, which — same as the app's own "add a system" picker —
// is never a real system itself, only hvac_indoor/hvac_outdoor are) and
// RECURRENCE_OPTIONS's keys. Duplicated rather than imported since this
// Deno function can't import from the Expo app's bundle — same reason
// create-checkout-session duplicates the plan ids instead of importing
// them.
const VALID_SYSTEM_CATEGORIES = [
  "hvac_indoor", "hvac_outdoor", "water_heater", "roof", "plumbing", "toilet", "faucet", "sink",
  "electrical", "generator", "solar", "ev_charger", "appliance", "windows", "exterior",
  "garage_door", "gutters", "balcony", "deck", "garden",
];
const VALID_RECURRENCES = ["daily", "weekly", "monthly", "quarterly", "semiannually", "annually"];

// Same table as RECURRENCE_STEP in mobile/src/lib/forecast.js and in
// mcp-server/index.ts — duplicated for the same reason as
// VALID_SYSTEM_CATEGORIES above (this Deno function can't import from the
// Expo app's bundle, and mcp-server is a separate function).
const RECURRENCE_STEP: Record<string, { days?: number; months?: number }> = {
  daily: { days: 1 },
  weekly: { days: 7 },
  monthly: { months: 1 },
  quarterly: { months: 3 },
  semiannually: { months: 6 },
  annually: { months: 12 },
};

// Port of advanceDueDate in mobile/src/lib/forecast.js (same as
// mcp-server/index.ts): the due date one repeat after `dateStr`,
// calendar-based and clamped to the target month's length (so Jan 31 +
// monthly lands on Feb 28, not spills into March).
function advanceDueDate(dateStr: string, recurrence: string): string | null {
  const step = RECURRENCE_STEP[recurrence];
  const m = /^(\d{4})-(\d{2})-(\d{2})/.exec(dateStr || "");
  if (!step || !m) return null;
  const y = Number(m[1]);
  const mo = Number(m[2]) - 1;
  const d = Number(m[3]);
  if (step.days) return new Date(Date.UTC(y, mo, d + step.days)).toISOString().slice(0, 10);

  const total = mo + (step.months || 0);
  const ty = y + Math.floor(total / 12);
  const tm = ((total % 12) + 12) % 12;
  const lastDay = new Date(Date.UTC(ty, tm + 1, 0)).getUTCDate();
  return `${ty}-${String(tm + 1).padStart(2, "0")}-${String(Math.min(d, lastDay)).padStart(2, "0")}`;
}

// Port of nextDueAfterCompletion in mobile/src/lib/forecast.js (same as
// mcp-server/index.ts): normally one period after the task's own due date,
// but if that would still be in the past (the task sat overdue through
// several of its own periods), one period after the actual completion date
// instead — so one real completion clears every missed instance at once.
function nextDueAfterCompletion(dueDate: string, recurrence: string, completedOn: string): string | null {
  const next = advanceDueDate(dueDate, recurrence);
  if (next && completedOn && next <= completedOn) return advanceDueDate(completedOn, recurrence);
  return next;
}

// Tool definitions sent to Claude (Anthropic's tool-use format). Each one
// is a thin wrapper around a plain read/insert/update on the user's own
// systems/tasks/expenses — see executeTool below for what actually runs
// when Claude calls one. Mirrors the tool set mcp-server/index.ts exposes
// to claude.ai itself, so both surfaces can do the same things.
const TOOLS = [
  {
    name: "list_systems",
    description:
      "Lists the user's home systems, appliances, and structure items, including each one's id, category, brand/model, and location. The home context below already lists these, so you normally don't need this — call it only if you need a fresh/plain listing (e.g. after this conversation added or changed one).",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "add_system",
    description:
      "Adds a new system, appliance, or structure item to the user's home inventory. Call this only when the user explicitly asks to add/log/register one (e.g. \"add my HVAC\", \"I just got a new water heater\", \"add my fridge, it's a Whirlpool model ABC123\"). Ask a short clarifying question first instead of guessing if the category is unclear. Check the systems already listed in the home context first — if one that matches seems to already exist, confirm with the user rather than creating a duplicate.",
    input_schema: {
      type: "object",
      properties: {
        category: {
          type: "string",
          enum: VALID_SYSTEM_CATEGORIES,
          description:
            "The kind of system. Use hvac_indoor/hvac_outdoor for HVAC components (never plain \"hvac\"), and \"appliance\" for any kitchen/laundry appliance (fridge, dishwasher, washer, dryer, microwave, etc.).",
        },
        brand: {
          type: "string",
          description:
            "For category \"appliance\", this is the appliance's own name/type (e.g. \"Refrigerator\", \"Dishwasher\") — not its manufacturer. For every other category, this is the manufacturer/brand name (e.g. \"Carrier\", \"Rheem\"). Omit if not given.",
        },
        model: { type: "string", description: "Model number, if given." },
        serial_number: { type: "string", description: "Serial number, if given." },
        location: { type: "string", description: "Where in or around the home it is (e.g. \"Basement\", \"Backyard\"), if given." },
      },
      required: ["category"],
    },
  },
  {
    name: "add_task",
    description:
      "Adds a maintenance or preventative-maintenance task/reminder, optionally tied to one of the user's existing systems. Call this only when the user explicitly asks to add, schedule, or remind them about one (e.g. \"remind me to change the HVAC filter every 3 months\", \"add a task to inspect the roof next spring\"). Resolve any relative date (\"next week\", \"in 3 months\") into an absolute date yourself using today's date from the home context above — never pass the relative phrase through. If nothing about timing is given at all, default to 14 days from today rather than asking. If the task is tied to one of the systems listed in the home context, pass that system's id exactly as given there.",
    input_schema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short task title, e.g. \"Replace HVAC filter\"." },
        due_date: { type: "string", description: "The next (or only) due date, as YYYY-MM-DD." },
        system_id: {
          type: "string",
          description: "The id of the system this task belongs to, exactly as listed in the home context. Omit for a general household task not tied to one system.",
        },
        recurrence: { type: "string", enum: VALID_RECURRENCES, description: "How often it repeats. Omit for a one-time task." },
      },
      required: ["title", "due_date"],
    },
  },
  {
    name: "list_tasks",
    description:
      "Lists the user's maintenance tasks, including each one's id, title, due date, completion status, recurrence, and linked system id. Defaults to open (not yet completed) tasks, soonest due first. The home context below already lists open tasks, so you normally don't need this — call it only for a fresh listing, or when include_completed is needed, or to get a task's exact id for complete_task.",
    input_schema: {
      type: "object",
      properties: {
        include_completed: { type: "boolean", description: "Set true to also include already-completed tasks. Defaults to false (open tasks only)." },
      },
    },
  },
  {
    name: "complete_task",
    description:
      "Marks a task as done. Call this only when the user explicitly says they finished/did a task. If the task recurs, this also schedules its next occurrence as a new task, same as completing it in the app does — so no separate add_task call is needed for that. Call list_tasks first if you don't already have the task's exact id.",
    input_schema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "The id of the task to complete, from list_tasks or the home context." },
        completed_date: { type: "string", description: "The date it was actually done, as YYYY-MM-DD. Defaults to today if omitted." },
      },
      required: ["task_id"],
    },
  },
  {
    name: "add_expense",
    description:
      "Logs a home-related expense. Call this only when the user explicitly asks to log/record a cost or expense. Resolve any relative date (\"yesterday\", \"last week\") into an absolute date yourself using today's date from the home context above — never pass the relative phrase through. If the expense is for an existing system, pass that system's id exactly as listed in the home context.",
    input_schema: {
      type: "object",
      properties: {
        amount: { type: "number", description: "The cost, in dollars, e.g. 149.99." },
        date: { type: "string", description: "When it was paid/incurred, as YYYY-MM-DD. Defaults to today if omitted." },
        category: { type: "string", description: "A short category, e.g. \"Maintenance\", \"Repair\", \"Utilities\". Omit if not given." },
        note: { type: "string", description: "A short description, e.g. \"New HVAC filter\". Omit if not given." },
        system_id: { type: "string", description: "The id of the system this expense is for, exactly as listed in the home context. Omit for a general household expense not tied to one system." },
      },
      required: ["amount"],
    },
  },
];

// Same tools, translated to OpenAI's function-calling shape for the
// OpenRouter path — the Messages API's {name, input_schema} isn't what
// OpenRouter's (OpenAI-compatible) endpoint expects.
const OPENROUTER_TOOLS = TOOLS.map((t) => ({
  type: "function",
  function: { name: t.name, description: t.description, parameters: t.input_schema },
}));

// Runs one tool call Claude asked for, against the signed-in user's own
// data (via supabaseAuthed, so normal row-level security applies — same as
// every insert the app itself ever does). Never throws: a failure (bad
// input, the free-plan system-limit trigger, anything) comes back as
// `ok: false` with a plain-English message, which gets handed to Claude as
// the tool's result so it can explain the failure to the user in its own
// reply, instead of the whole request blowing up.
async function executeTool(
  name: string,
  input: Record<string, unknown>,
  // deno-lint-ignore no-explicit-any
  supabaseAuthed: any
): Promise<{ ok: boolean; message: string }> {
  try {
    if (name === "list_systems") {
      const { data, error } = await supabaseAuthed.from("systems").select("*").order("created_at", { ascending: true });
      if (error) return { ok: false, message: error.message };
      if (!data || data.length === 0) return { ok: true, message: "No systems logged yet." };
      const lines = data.map((s: Record<string, unknown>) => {
        const parts = [`id: ${s.id}`, `category: ${s.category}`];
        if (s.brand) parts.push(`brand: ${s.brand}`);
        if (s.model) parts.push(`model: ${s.model}`);
        if (s.location) parts.push(`location: ${s.location}`);
        return `- ${parts.join(", ")}`;
      });
      return { ok: true, message: lines.join("\n") };
    }

    if (name === "add_system") {
      const category = String(input.category || "");
      if (!VALID_SYSTEM_CATEGORIES.includes(category)) {
        return { ok: false, message: `"${category}" isn't a valid system category.` };
      }
      const { data, error } = await supabaseAuthed
        .from("systems")
        .insert({
          category,
          brand: input.brand ? String(input.brand) : null,
          model: input.model ? String(input.model) : null,
          serial_number: input.serial_number ? String(input.serial_number) : null,
          location: input.location ? String(input.location) : null,
        })
        .select()
        .single();
      if (error) return { ok: false, message: error.message };
      return { ok: true, message: `Added. New system id: ${data.id}, category: ${data.category}.` };
    }

    if (name === "add_task") {
      const title = String(input.title || "").trim();
      const dueDate = String(input.due_date || "").trim();
      if (!title || !dueDate) return { ok: false, message: "title and due_date are both required." };
      const recurrence = input.recurrence ? String(input.recurrence) : null;
      if (recurrence && !VALID_RECURRENCES.includes(recurrence)) {
        return { ok: false, message: `"${recurrence}" isn't a valid recurrence.` };
      }
      const { data, error } = await supabaseAuthed
        .from("tasks")
        .insert({
          title,
          due_date: dueDate,
          system_id: input.system_id ? String(input.system_id) : null,
          recurrence,
        })
        .select()
        .single();
      if (error) return { ok: false, message: error.message };
      return { ok: true, message: `Added. New task id: ${data.id}, due ${data.due_date}.` };
    }

    if (name === "list_tasks") {
      const includeCompleted = input.include_completed === true;
      let query = supabaseAuthed.from("tasks").select("*");
      if (!includeCompleted) query = query.eq("completed", false);
      const { data, error } = await query.order("due_date", { ascending: true });
      if (error) return { ok: false, message: error.message };
      if (!data || data.length === 0) return { ok: true, message: includeCompleted ? "No tasks logged yet." : "No open tasks." };
      const lines = data.map((t: Record<string, unknown>) => {
        const parts = [`id: ${t.id}`, `title: ${t.title}`, `due: ${t.due_date}`, `completed: ${t.completed}`];
        if (t.recurrence) parts.push(`recurrence: ${t.recurrence}`);
        if (t.system_id) parts.push(`system_id: ${t.system_id}`);
        return `- ${parts.join(", ")}`;
      });
      return { ok: true, message: lines.join("\n") };
    }

    if (name === "complete_task") {
      const taskId = String(input.task_id || "").trim();
      if (!taskId) return { ok: false, message: "task_id is required." };
      const completedDate = input.completed_date ? String(input.completed_date) : new Date().toISOString().slice(0, 10);

      const { data: task, error: fetchError } = await supabaseAuthed.from("tasks").select("*").eq("id", taskId).maybeSingle();
      if (fetchError) return { ok: false, message: fetchError.message };
      if (!task) return { ok: false, message: `No task found with id "${taskId}".` };

      const { error: updateError } = await supabaseAuthed
        .from("tasks")
        .update({ completed: true, completed_date: completedDate, reopened_at: null })
        .eq("id", taskId);
      if (updateError) return { ok: false, message: updateError.message };

      if (task.recurrence) {
        const nextDueDate = nextDueAfterCompletion(task.due_date, task.recurrence, completedDate);
        if (nextDueDate) {
          const { error: insertError } = await supabaseAuthed.from("tasks").insert({
            title: task.title,
            due_date: nextDueDate,
            system_id: task.system_id,
            completed: false,
            recurrence: task.recurrence,
          });
          if (insertError) return { ok: false, message: insertError.message };
          return { ok: true, message: `Completed "${task.title}". Next occurrence scheduled for ${nextDueDate}.` };
        }
      }
      return { ok: true, message: `Completed "${task.title}".` };
    }

    if (name === "add_expense") {
      const amount = Number(input.amount);
      if (!input.amount || Number.isNaN(amount)) return { ok: false, message: "amount is required and must be a number." };
      const date = input.date ? String(input.date) : new Date().toISOString().slice(0, 10);
      const { data, error } = await supabaseAuthed
        .from("expenses")
        .insert({
          amount,
          date,
          category: input.category ? String(input.category) : null,
          note: input.note ? String(input.note) : null,
          system_id: input.system_id ? String(input.system_id) : null,
        })
        .select()
        .single();
      if (error) return { ok: false, message: error.message };
      return { ok: true, message: `Logged. New expense id: ${data.id}, amount: $${data.amount}, date: ${data.date}.` };
    }

    return { ok: false, message: `Unknown tool "${name}".` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Unknown error" };
  }
}

// A cheap, free-model classification of the user's latest message: "simple"
// (directly answerable by one of the tools above — adding/listing/
// completing a system, task, or expense, with clear details — the kind of
// thing that doesn't need Claude-level reasoning) vs. "complex" (anything
// needing analysis, comparison, recommendations, or multi-step reasoning
// over the data, or anything ambiguous). Defaults to "complex" on any
// failure, since that just routes to the normal Claude path — never to a
// worse outcome.
async function classifyComplexity(openrouterKey: string, latestUserMessage: string): Promise<"simple" | "complex"> {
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
              'Classify the user\'s message as exactly one word: "simple" if it is a direct, clear request to do ONE of: add/log/register a system, add/schedule a maintenance task, mark/complete a task as done, log an expense/cost, or list/show their existing systems or tasks as-is (no comparison or analysis of them). Reply "complex" for anything else at all: questions that need analysis, comparisons, recommendations, general advice, multi-step requests, or anything ambiguous or missing details. Reply with only that one word, nothing else — no preamble, no explanation, no punctuation.',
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
async function runClaudeLoop(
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
async function runOpenRouterLoop(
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

// The user's own calendar day for a moment in time, not the server's (UTC):
// something logged at 8 PM US time is already "tomorrow" in UTC, which is how
// relative dates like "yesterday" ended up wrong. `utcOffsetMinutes` is what
// the app sends - JavaScript's getTimezoneOffset(), i.e. how many minutes the
// phone's clock is *behind* UTC (300 for US Eastern in winter).
function localDay(when: Date, utcOffsetMinutes: number): string {
  return new Date(when.getTime() - utcOffsetMinutes * 60000).toISOString().slice(0, 10);
}

// "today" / "yesterday" / "3 days ago" for a YYYY-MM-DD day, worked out here
// so the model reads it instead of doing date arithmetic itself.
function daysAgoText(day: string, today: string): string {
  const days = Math.round((Date.parse(`${today}T00:00:00Z`) - Date.parse(`${day}T00:00:00Z`)) / 86400000);
  if (Number.isNaN(days) || days <= 0) return "today";
  if (days === 1) return "yesterday";
  return `${days} days ago`;
}

// `problems` and `completedTasks` are this one system's rows only (grouped
// by buildHomeContext below) — past problem reports and finished maintenance
// work, so the assistant has history the next time the user brings this
// system up, instead of starting from zero every conversation.
function describeSystem(
  s: Record<string, unknown>,
  problems: Record<string, unknown>[],
  completedTasks: Record<string, unknown>[],
  today: string,
  utcOffsetMinutes: number
) {
  // The id is included so the add_task tool can be told exactly which
  // system a new task belongs to — see its description above.
  const parts = [`${s.brand || "Unknown brand"} ${s.model || ""}`.trim(), `id: ${s.id}`, `category: ${s.category}`];
  if (s.location) parts.push(`location: ${s.location}`);
  if (s.purchase_date) parts.push(`installed: ${s.purchase_date}`);
  if (s.expected_life_years) parts.push(`expected life: ${s.expected_life_years} years`);
  if (s.replacement_cost) parts.push(`est. replacement cost: $${s.replacement_cost}`);
  if (s.warranty_expiration) parts.push(`warranty until: ${s.warranty_expiration}`);
  if (s.filter_size) parts.push(`filter size: ${s.filter_size}`);
  let line = `- ${parts.join(", ")}`;
  if (problems.length) {
    line += `\n  Reported problems (${problems.length}): ${problems
      .map((p) => {
        const when = p.created_at ? new Date(String(p.created_at)) : null;
        const day = when && !Number.isNaN(when.getTime()) ? localDay(when, utcOffsetMinutes) : null;
        return `"${p.description}"${day ? ` (reported ${day}, ${daysAgoText(day, today)})` : ""}`;
      })
      .join("; ")}`;
  }
  if (completedTasks.length) {
    line += `\n  Completed maintenance: ${completedTasks
      .map((t) => {
        const day = typeof t.completed_date === "string" ? t.completed_date.slice(0, 10) : "";
        return `${t.title}${/^\d{4}-\d{2}-\d{2}$/.test(day) ? ` (${day}, ${daysAgoText(day, today)})` : ""}`;
      })
      .join("; ")}`;
  }
  return line;
}

function buildHomeContext(
  profile: Record<string, unknown> | null,
  systems: Record<string, unknown>[],
  tasks: Record<string, unknown>[],
  systemProblems: Record<string, unknown>[],
  utcOffsetMinutes: number
) {
  const lines: string[] = [];
  // Overdue/upcoming is computed here, not left for the model to work out —
  // an LLM has no reliable notion of "today" (it isn't told, and would
  // otherwise guess from training data), so without this every open task
  // just got lumped under "Upcoming tasks" regardless of its due date,
  // making overdue ones invisible to questions like "what's overdue?".
  // "Today" is the user's own day (see localDay), not the server's.
  const today = localDay(new Date(), utcOffsetMinutes);
  lines.push(`Today's date: ${today}`);

  if (profile) {
    lines.push(`Property: ${profile.property_name || "Unnamed"} at ${profile.address || "address not set"}`);
    const specs = [
      profile.bedrooms && `${profile.bedrooms} bed`,
      profile.bathrooms && `${profile.bathrooms} bath`,
      profile.square_footage && `${profile.square_footage} sqft`,
      profile.lot_size && `${profile.lot_size} sqft lot`,
      profile.year_built && `built ${profile.year_built}`,
      profile.property_type,
    ].filter(Boolean);
    if (specs.length) lines.push(`Specs: ${specs.join(", ")}`);
    const features = [
      profile.roof_type && `${profile.roof_type} roof`,
      profile.heating_type && `${profile.heating_type} heating`,
      profile.cooling_type && `${profile.cooling_type} cooling`,
      profile.foundation_type && `${profile.foundation_type} foundation`,
      profile.has_garage && "garage",
      profile.has_pool && "pool",
      profile.has_fireplace && "fireplace",
    ].filter(Boolean);
    if (features.length) lines.push(`Features: ${features.join(", ")}`);
    if (profile.property_value) lines.push(`Estimated value: $${profile.property_value}`);
  }

  const problemsBySystem = new Map<string, Record<string, unknown>[]>();
  for (const p of systemProblems) {
    const key = String(p.system_id);
    (problemsBySystem.get(key) || problemsBySystem.set(key, []).get(key)!).push(p);
  }
  const completedBySystem = new Map<string, Record<string, unknown>[]>();
  for (const t of tasks) {
    if (!t.completed || !t.system_id) continue;
    const key = String(t.system_id);
    (completedBySystem.get(key) || completedBySystem.set(key, []).get(key)!).push(t);
  }

  lines.push(
    systems.length
      ? `\nSystems (${systems.length}):\n${systems
          .map((s) =>
            describeSystem(s, problemsBySystem.get(String(s.id)) || [], completedBySystem.get(String(s.id)) || [], today, utcOffsetMinutes)
          )
          .join("\n")}`
      : "\nNo systems logged yet."
  );

  const openTasks = tasks.filter((t) => !t.completed);
  // String comparison works here since due_date is a plain "YYYY-MM-DD".
  const overdueTasks = openTasks.filter((t) => typeof t.due_date === "string" && t.due_date < today);
  const upcomingTasks = openTasks.filter((t) => !(typeof t.due_date === "string" && t.due_date < today));

  lines.push(
    overdueTasks.length
      ? `\nOverdue tasks (${overdueTasks.length}):\n${overdueTasks.map((t) => `- ${t.title} (was due ${t.due_date})`).join("\n")}`
      : "\nNo overdue tasks."
  );
  lines.push(
    upcomingTasks.length
      ? `\nUpcoming tasks:\n${upcomingTasks.map((t) => `- ${t.title}${t.due_date ? ` (due ${t.due_date})` : ""}`).join("\n")}`
      : "\nNo other upcoming tasks."
  );

  return lines.join("\n");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") {
    return new Response(null, { headers: CORS_HEADERS });
  }

  // The Free plan allows 10 questions per rolling 24 hours. The count lives in
  // the database (claim_ai_use, migration 0031) so it can't be bypassed from
  // the app; paid plans come back as unlimited. A use is claimed up front and
  // handed back below if the question then fails, so errors don't cost the
  // user one of their questions.
  // deno-lint-ignore no-explicit-any
  let admin: any = null;
  let claimId: string | null = null;

  try {
    const authHeader = req.headers.get("Authorization") || "";
    const token = authHeader.replace(/^Bearer\s+/i, "");
    const supabaseAuthed = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: `Bearer ${token}` } } }
    );
    const { data: { user }, error: authError } = await supabaseAuthed.auth.getUser(token);
    if (authError || !user) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), {
        status: 401,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const { messages, utcOffsetMinutes: rawOffset } = await req.json();
    // The phone's offset from UTC, so dates are the user's own (see localDay).
    // Older app versions don't send it, and anything implausible is ignored:
    // both fall back to plain UTC, which is what this always used.
    const utcOffsetMinutes = typeof rawOffset === "number" && Number.isFinite(rawOffset) && Math.abs(rawOffset) <= 14 * 60 ? Math.round(rawOffset) : 0;
    if (!Array.isArray(messages) || messages.length === 0) {
      return new Response(JSON.stringify({ error: "messages is required" }), {
        status: 400,
        headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
      });
    }

    const anthropicKey = Deno.env.get("ANTHROPIC_API_KEY");
    if (!anthropicKey) throw new Error("ANTHROPIC_API_KEY is not configured");

    admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
    const { data: claim, error: claimError } = await admin.rpc("claim_ai_use", { p_user_id: user.id, p_kind: "chat" });
    if (claimError) throw new Error(`Could not check your plan: ${claimError.message}`);
    if (!claim.allowed) {
      return new Response(
        JSON.stringify({
          error: `You've used your ${claim.limit} free questions for today.`,
          code: "limit_reached",
          kind: "chat",
          limit: claim.limit,
          resetsAt: claim.resetsAt,
        }),
        { status: 429, headers: { ...CORS_HEADERS, "Content-Type": "application/json" } }
      );
    }
    claimId = claim.claimId ?? null;

    const [{ data: profile }, { data: systems }, { data: tasks }, { data: systemProblems }] = await Promise.all([
      supabaseAuthed.from("profiles").select("*").eq("user_id", user.id).maybeSingle(),
      supabaseAuthed.from("systems").select("*").order("created_at", { ascending: true }),
      supabaseAuthed.from("tasks").select("*").order("due_date", { ascending: true }),
      supabaseAuthed.from("system_problems").select("*").order("created_at", { ascending: true }),
    ]);

    const homeContext = buildHomeContext(profile, systems || [], tasks || [], systemProblems || [], utcOffsetMinutes);
    const systemPrompt = `You are the in-app assistant for MyHouse OS, a home-maintenance tracking app. Answer the user's question helpfully and concisely (2-4 sentences unless they ask for more detail), grounded in their actual home data below when relevant. If something isn't in their data, say so rather than guessing specifics about their property, and suggest they log it in the app if that would help. You can also answer general home-maintenance questions not tied to their specific data.

You can also act on their behalf with the add_system, add_task, complete_task, and add_expense tools, and look things up fresh with list_systems/list_tasks — see each tool's own description for exactly when to use it and what it needs. Only call a tool once you actually have what it needs; ask one short clarifying question first if something required is missing or ambiguous, rather than guessing. After a tool call succeeds, briefly confirm what you did; if it fails, explain why in plain terms instead of retrying blindly.

Problem reports: a system's "Reported problems" list below is the only record of problems the user has reported. Only say a problem was already reported or logged if it appears in that list, and when you give its date use the "reported ... (N days ago)" wording shown there instead of working it out yourself. Never treat when a system was added or installed as a problem report. The app's "Report a problem" form logs the problem a moment before it opens this chat with it, so an entry dated today that matches what the user just described is one they are reporting right now: tell them it has been logged, not that it was already reported earlier.

Their home:
${homeContext}`;

    const conversationMessages = messages.slice(-MAX_MESSAGES).map((m: { role: string; content: string }) => ({
      role: m.role === "assistant" ? "assistant" : "user",
      content: m.content,
    }));

    // Route cheaply-classified "simple" requests (directly answerable by one
    // of the tools above) to a free OpenRouter model instead of Claude;
    // anything else goes to Claude. TEMPORARY while debugging the
    // OpenRouter path: no fallback on failure here — an OpenRouter error
    // propagates up to the outer catch and returns a 500, instead of being
    // silently swallowed and masked by a Claude retry. Put the try/catch
    // back around runOpenRouterLoop (falling back to runClaudeLoop on
    // failure) once that path is confirmed working.
    const openrouterKey = Deno.env.get("OPENROUTER_API_KEY");
    let result: { reply: string; actionsPerformed: string[] } | null = null;
    // Which path actually answered — returned in the response below so this
    // is visible per-request without digging through function logs.
    let source: "openrouter" | "claude" = "claude";

    if (openrouterKey) {
      const latestUserMessage = String(conversationMessages[conversationMessages.length - 1]?.content ?? "");
      const complexity = await classifyComplexity(openrouterKey, latestUserMessage);
      console.log(`classified as "${complexity}"`);
      if (complexity === "simple") {
        result = await runOpenRouterLoop(openrouterKey, systemPrompt, conversationMessages, supabaseAuthed);
        source = "openrouter";
      }
    }

    if (!result) {
      result = await runClaudeLoop(anthropicKey, systemPrompt, conversationMessages, supabaseAuthed);
      source = "claude";
    }
    console.log(`answered by ${source}`);
    const { reply, actionsPerformed } = result;

    return new Response(JSON.stringify({ reply, actionsPerformed, source }), {
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  } catch (err) {
    if (admin && claimId) await admin.from("ai_usage").delete().eq("id", claimId);
    return new Response(JSON.stringify({ error: err instanceof Error ? err.message : "Unknown error" }), {
      status: 500,
      headers: { ...CORS_HEADERS, "Content-Type": "application/json" },
    });
  }
});
