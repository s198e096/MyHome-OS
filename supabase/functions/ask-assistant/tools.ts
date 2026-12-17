// The tools the assistant model (OpenAI, see llm.ts) can call on the user's
// behalf, plus the plain read/insert/update logic that actually runs when
// one is called. Mirrors the tool set mcp-server/index.ts exposes to
// claude.ai itself, so both surfaces can do the same things.

// Mirrors CATEGORY_META's keys in mobile/src/lib/constants.js (minus the
// bare "hvac" parent, which — same as the app's own "add a system" picker —
// is never a real system itself, only hvac_indoor/hvac_outdoor are) and
// RECURRENCE_OPTIONS's keys. Duplicated rather than imported since this
// Deno function can't import from the Expo app's bundle — same reason
// create-checkout-session duplicates the plan ids instead of importing
// them.
export const VALID_SYSTEM_CATEGORIES = [
  "hvac_indoor", "hvac_outdoor", "water_heater", "roof", "plumbing", "toilet", "faucet", "sink",
  "electrical", "generator", "solar", "ev_charger", "appliance", "windows", "exterior",
  "garage_door", "gutters", "balcony", "deck", "garden",
];
export const VALID_RECURRENCES = ["daily", "weekly", "monthly", "quarterly", "semiannually", "annually"];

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

// Tool definitions in {name, description, input_schema} form (converted to
// OpenAI's shape as OPENAI_TOOLS below). Each one
// is a thin wrapper around a plain read/insert/update on the user's own
// systems/tasks/expenses — see executeTool below for what actually runs
// when the model calls one.
export const TOOLS = [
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
      "Adds a maintenance or preventative-maintenance task/reminder, optionally tied to one of the user's existing systems. Call this only when the user explicitly asks to add, schedule, or remind them about one (e.g. \"remind me to change the HVAC filter every 3 months\", \"add a task to inspect the roof next spring\"). Resolve any relative date (\"next week\", \"in 3 months\") into an absolute date yourself using today's date from the home context above — never pass the relative phrase through. If the user didn't say how often it repeats (or that it's one-time), don't call this yet: ask one short question whether it's one-time or recurring and how often, and when it's first due if that wasn't given either. The only exception is an obvious one-off errand with a date (e.g. \"call the plumber on Friday\"), which you can add as one-time. If they gave the frequency but no start date, use 14 days from today. If the task is tied to one of the systems listed in the home context, pass that system's id exactly as given there.",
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
      "Lists the user's maintenance tasks, including each one's id, title, due date, completion status, recurrence, and linked system id. Defaults to open (not yet completed) tasks, soonest due first. The home context below already lists open tasks with their ids, so you normally don't need this — call it only for a fresh listing (e.g. after this conversation added or changed one) or when include_completed is needed.",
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
      "Marks a task as done. Call this only when the user explicitly says they finished/did a task. If the task recurs, this also schedules its next occurrence as a new task, same as completing it in the app does — so no separate add_task call is needed for that. Open tasks' ids are listed in the home context; call list_tasks only if the task isn't there (e.g. it was added earlier in this conversation).",
    input_schema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "The id of the task to complete, exactly as listed in the home context (or from list_tasks)." },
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

// Same tools, translated to the Responses API's function-tool shape. strict
// is off because strict mode requires every property to be listed as
// required, and most of these arguments are optional.
export const OPENAI_TOOLS = TOOLS.map((t) => ({
  type: "function",
  name: t.name,
  description: t.description,
  parameters: t.input_schema,
  strict: false,
}));

// Runs one tool call the model asked for, against the signed-in user's own
// data (via supabaseAuthed, so normal row-level security applies — same as
// every insert the app itself ever does). Never throws: a failure (bad
// input, the free-plan system-limit trigger, anything) comes back as
// `ok: false` with a plain-English message, which gets handed to the model as
// the tool's result so it can explain the failure to the user in its own
// reply, instead of the whole request blowing up.
export async function executeTool(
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
