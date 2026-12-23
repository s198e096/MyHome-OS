// The tools the assistant model (OpenAI, see llm.ts) can call on the user's
// behalf, plus the plain read/insert/update/delete logic that actually runs
// when one is called. The add/list/complete tools mirror the ones
// mcp-server/index.ts exposes to claude.ai; the edit, delete and document
// tools are this assistant's only.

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
// The document types the app's own document form offers (ItemFields.js).
export const VALID_DOCUMENT_TYPES = ["Receipt", "Warranty", "Invoice", "Manual", "Maintenance Invoice", "Label"];

// What a tool call needs beyond its arguments. attachedPhotoUrls: the photos
// the user attached in this conversation (already limited to their own
// storage folder by index.ts) — the only files a tool may attach, so the
// model can't attach a link it made up or found elsewhere.
export type ToolContext = { attachedPhotoUrls: string[] };

// Same as storedPhotoPath in mobile/src/lib/manual-links.js: the path of a
// file in our own "photos" bucket, or null for any other URL (a ManualsLib
// link), which isn't ours to delete.
function storedPhotoPath(url: unknown): string | null {
  if (typeof url !== "string") return null;
  const m = url.match(/\/storage\/v1\/object\/public\/photos\/([^?#]+)(?:[?#].*)?$/i);
  return m ? decodeURIComponent(m[1]) : null;
}

// Removes a deleted document's file from storage, same as the app's
// deleteDocument. Best-effort: the document is gone either way.
// deno-lint-ignore no-explicit-any
async function removeStoredPhoto(supabaseAuthed: any, url: unknown) {
  const path = storedPhotoPath(url);
  if (!path) return;
  try {
    await supabaseAuthed.storage?.from("photos").remove([path]);
  } catch {
    // ignore
  }
}

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// A photo_url argument, checked against the photos attached in this
// conversation. Returns the URL, or an error message for the model.
function checkPhotoUrl(value: unknown, ctx: ToolContext): { url: string } | { error: string } {
  const url = String(value || "").trim();
  if (!ctx.attachedPhotoUrls.includes(url)) {
    return {
      error: ctx.attachedPhotoUrls.length
        ? "photo_url must be one of the photo URLs the user attached in this conversation, copied exactly."
        : "The user hasn't attached a photo in this conversation. Ask them to attach one with the photo button, then try again.",
    };
  }
  return { url };
}

// Builds an update patch from the tool input: only keys the model actually
// passed are changed; null or "" clears a field. Returns an error message
// for an invalid value.
type FieldSpec = { column: string; kind: "text" | "number" | "integer" | "date"; required?: boolean };
function buildPatch(input: Record<string, unknown>, fields: Record<string, FieldSpec>): { patch: Record<string, unknown> } | { error: string } {
  const patch: Record<string, unknown> = {};
  for (const [key, spec] of Object.entries(fields)) {
    if (!(key in input)) continue;
    const raw = input[key];
    const empty = raw === null || raw === undefined || (typeof raw === "string" && raw.trim() === "");
    if (empty) {
      if (spec.required) return { error: `${key} can't be cleared.` };
      patch[spec.column] = null;
      continue;
    }
    if (spec.kind === "number" || spec.kind === "integer") {
      const n = Number(raw);
      if (Number.isNaN(n) || (spec.kind === "integer" && !Number.isInteger(n))) return { error: `${key} must be a number.` };
      patch[spec.column] = n;
    } else if (spec.kind === "date") {
      const d = String(raw).trim();
      if (!DATE_RE.test(d)) return { error: `${key} must be a date as YYYY-MM-DD.` };
      patch[spec.column] = d;
    } else {
      patch[spec.column] = String(raw).trim();
    }
  }
  return { patch };
}

// Updates one of the user's rows by id (RLS limits it to their own).
// deno-lint-ignore no-explicit-any
async function updateById(supabaseAuthed: any, table: string, id: string, patch: Record<string, unknown>) {
  return await supabaseAuthed.from(table).update(patch).eq("id", id).select().maybeSingle();
}

// Deletes one of the user's rows by id, returning the deleted row (null if
// there was no such row of theirs).
// deno-lint-ignore no-explicit-any
async function deleteById(supabaseAuthed: any, table: string, id: string) {
  return await supabaseAuthed.from(table).delete().eq("id", id).select().maybeSingle();
}

// A short description of a row for tool results ("Replace HVAC filter").
function describeSystemRow(s: Record<string, unknown>): string {
  return [s.brand, s.model].filter(Boolean).join(" ") || String(s.category || "system");
}

// A nullable string property, for edit tools: null clears the field.
const nullableString = (description: string) => ({ type: ["string", "null"], description });
const nullableNumber = (description: string) => ({ type: ["number", "null"], description });

const EDIT_NOTE =
  " Pass only the fields to change; anything left out stays as it is. Pass null to clear an optional field.";
const DELETE_NOTE =
  " Deleting can't be undone: call this only when the user has clearly asked to delete this specific item (e.g. \"delete the gutter task\"). If they only hinted at it, or more than one item could match, ask first.";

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
      "Logs a home-related expense. Call this only when the user explicitly asks to log/record a cost or expense, or sends a photo of a receipt or invoice to log. When the expense comes from an attached receipt photo, pass that photo as photo_url so it's saved with the expense. Resolve any relative date (\"yesterday\", \"last week\") into an absolute date yourself using today's date from the home context above — never pass the relative phrase through. If the expense is for an existing system, pass that system's id exactly as listed in the home context.",
    input_schema: {
      type: "object",
      properties: {
        amount: { type: "number", description: "The cost, in dollars, e.g. 149.99." },
        date: { type: "string", description: "When it was paid/incurred, as YYYY-MM-DD. Defaults to today if omitted." },
        category: { type: "string", description: "A short category, e.g. \"Maintenance\", \"Repair\", \"Utilities\". Omit if not given." },
        note: { type: "string", description: "A short description, e.g. \"New HVAC filter\". Omit if not given." },
        system_id: { type: "string", description: "The id of the system this expense is for, exactly as listed in the home context. Omit for a general household expense not tied to one system." },
        photo_url: {
          type: "string",
          description:
            "A photo of its receipt or invoice: one of the photo URLs the user attached in this conversation, copied exactly. It's saved with the expense (and filed in Documents), so don't also call add_document for the same photo.",
        },
        receipt_type: {
          type: "string",
          enum: ["Maintenance Invoice", "Receipt"],
          description: "Only with photo_url: \"Maintenance Invoice\" for work/labor (the default), \"Receipt\" for a purchase.",
        },
      },
      required: ["amount"],
    },
  },
  {
    name: "update_task",
    description:
      "Edits one of the user's tasks: rename it, change its due date, how often it repeats, or which system it belongs to. Call this when the user asks to change, move, reschedule or rename a task. Resolve relative dates yourself using today's date from the home context." + EDIT_NOTE,
    input_schema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "The id of the task, exactly as listed in the home context (or from list_tasks)." },
        title: { type: "string", description: "New title." },
        due_date: { type: "string", description: "New due date, as YYYY-MM-DD." },
        recurrence: { type: ["string", "null"], enum: [...VALID_RECURRENCES, null], description: "How often it repeats; null makes it one-time." },
        system_id: nullableString("The id of the system it belongs to; null makes it a general task."),
      },
      required: ["task_id"],
    },
  },
  {
    name: "delete_task",
    description: "Deletes one of the user's tasks." + DELETE_NOTE + " To mark a task done, use complete_task instead.",
    input_schema: {
      type: "object",
      properties: { task_id: { type: "string", description: "The id of the task, exactly as listed in the home context (or from list_tasks)." } },
      required: ["task_id"],
    },
  },
  {
    name: "list_expenses",
    description:
      "Lists the user's expenses, newest first, with each one's id, amount, date, category, note and linked system id. The home context lists recent expenses already; call this for older ones or a fresh listing after a change.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "update_expense",
    description: "Edits one of the user's logged expenses: amount, date, category, note, vendor or linked system." + EDIT_NOTE,
    input_schema: {
      type: "object",
      properties: {
        expense_id: { type: "string", description: "The id of the expense, as listed in the home context (or from list_expenses)." },
        amount: { type: "number", description: "New amount, in dollars." },
        date: { type: "string", description: "New date, as YYYY-MM-DD." },
        category: nullableString("New category, e.g. \"Repair\"."),
        note: nullableString("New description."),
        vendor: nullableString("Who did the work, e.g. \"ABC Plumbing\"."),
        system_id: nullableString("The id of the system it was for; null makes it a general expense."),
      },
      required: ["expense_id"],
    },
  },
  {
    name: "delete_expense",
    description: "Deletes one of the user's logged expenses." + DELETE_NOTE,
    input_schema: {
      type: "object",
      properties: { expense_id: { type: "string", description: "The id of the expense, as listed in the home context (or from list_expenses)." } },
      required: ["expense_id"],
    },
  },
  {
    name: "update_system",
    description:
      "Edits one of the user's systems: its details (brand, model, serial number, location, install date, price, expected life, replacement cost, warranty end, filter size, category) or its photo. To set its photo, pass photo_url with a photo the user attached in this conversation." + EDIT_NOTE,
    input_schema: {
      type: "object",
      properties: {
        system_id: { type: "string", description: "The id of the system, exactly as listed in the home context." },
        category: { type: "string", enum: VALID_SYSTEM_CATEGORIES, description: "New category (same rules as add_system)." },
        brand: nullableString("Manufacturer, or for an \"appliance\" its own name/type (same as add_system)."),
        model: nullableString("Model number."),
        serial_number: nullableString("Serial number."),
        location: nullableString("Where it is."),
        purchase_date: nullableString("When it was installed or bought, as YYYY-MM-DD."),
        purchase_price: nullableNumber("What it cost, in dollars."),
        expected_life_years: nullableNumber("Expected life in whole years."),
        replacement_cost: nullableNumber("Estimated replacement cost, in dollars."),
        warranty_expiration: nullableString("When the warranty ends, as YYYY-MM-DD."),
        filter_size: nullableString("Filter size, e.g. \"16x25x1\"."),
        photo_url: nullableString("Its main photo: one of the photo URLs the user attached in this conversation, copied exactly. null removes the photo."),
      },
      required: ["system_id"],
    },
  },
  {
    name: "delete_system",
    description:
      "Deletes one of the user's systems." + DELETE_NOTE + " By default its tasks, expenses and documents are kept and become general (not tied to a system); only set delete_open_tasks or delete_documents if the user asked for those to go too. Completed tasks and expenses are always kept as history.",
    input_schema: {
      type: "object",
      properties: {
        system_id: { type: "string", description: "The id of the system, exactly as listed in the home context." },
        delete_open_tasks: { type: "boolean", description: "Also delete its open (not completed) tasks. Default false." },
        delete_documents: { type: "boolean", description: "Also delete its documents (manuals, receipts, warranty papers) and their files. Default false." },
      },
      required: ["system_id"],
    },
  },
  {
    name: "list_documents",
    description:
      "Lists the user's documents (receipts, warranties, invoices, manuals, labels) with each one's id, type, label and linked system id. The home context lists them already; call this only for a fresh listing after a change.",
    input_schema: { type: "object", properties: {} },
  },
  {
    name: "add_document",
    description:
      "Files a photo the user attached in this conversation as a document (receipt, warranty, invoice, manual, label) — on its own, on a system, or for an expense. Call this when the user asks to save, attach or add a photo/document/receipt to something. Every document needs a photo: if none is attached, ask them to attach one. For more than one photo, call this once per photo." +
      " For an expense that's already logged, pass expense_id: the photo is saved as that expense's receipt (filed under its system, as \"<expense note> Invoice\" unless you give a label). When you're logging a new expense from the photo, pass photo_url to add_expense instead of calling this.",
    input_schema: {
      type: "object",
      properties: {
        photo_url: { type: "string", description: "One of the photo URLs the user attached in this conversation, copied exactly." },
        type: { type: "string", enum: VALID_DOCUMENT_TYPES, description: "What kind of document it is. For an expense's receipt, \"Maintenance Invoice\" for work/labor and \"Receipt\" for a purchase." },
        label: { type: "string", description: "A short name, e.g. \"Water heater warranty\". Optional when expense_id is given." },
        system_id: { type: "string", description: "The id of the system it belongs to, as listed in the home context. Omit for a general document." },
        expense_id: { type: "string", description: "The id of the expense this is the receipt/invoice for, if any." },
      },
      required: ["photo_url", "type"],
    },
  },
  {
    name: "update_document",
    description:
      "Edits one of the user's documents: its label, type, linked system, or its photo (replace it with a photo the user attached in this conversation)." + EDIT_NOTE,
    input_schema: {
      type: "object",
      properties: {
        document_id: { type: "string", description: "The id of the document, as listed in the home context (or from list_documents)." },
        label: { type: "string", description: "New label." },
        type: { type: "string", enum: VALID_DOCUMENT_TYPES, description: "New type." },
        system_id: nullableString("The id of the system it belongs to; null makes it a general document."),
        photo_url: { type: "string", description: "A new photo: one of the photo URLs the user attached in this conversation, copied exactly." },
      },
      required: ["document_id"],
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
// every insert, update and delete the app itself ever does). Never throws: a failure (bad
// input, the free-plan system-limit trigger, anything) comes back as
// `ok: false` with a plain-English message, which gets handed to the model as
// the tool's result so it can explain the failure to the user in its own
// reply, instead of the whole request blowing up.
export async function executeTool(
  name: string,
  input: Record<string, unknown>,
  // deno-lint-ignore no-explicit-any
  supabaseAuthed: any,
  ctx: ToolContext = { attachedPhotoUrls: [] }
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

      // complete_task (migration 0037) marks it done and schedules a recurring
      // task's next occurrence in one transaction. Runs as the user, so RLS
      // limits it to their own tasks.
      const { data, error } = await supabaseAuthed.rpc("complete_task", {
        p_task_id: taskId,
        p_completed_date: completedDate,
      });
      if (error) return { ok: false, message: error.message };
      const { task, next_task: nextTask, already_completed: alreadyCompleted } = data;
      if (alreadyCompleted) return { ok: true, message: `"${task.title}" was already completed.` };
      if (nextTask) {
        return { ok: true, message: `Completed "${task.title}". Next occurrence scheduled for ${nextTask.due_date}.` };
      }
      return { ok: true, message: `Completed "${task.title}".` };
    }

    if (name === "add_expense") {
      const amount = Number(input.amount);
      if (!input.amount || Number.isNaN(amount)) return { ok: false, message: "amount is required and must be a number." };
      const date = input.date ? String(input.date) : new Date().toISOString().slice(0, 10);
      // Checked before anything is saved, so a bad photo doesn't leave the
      // expense logged without its receipt.
      let receiptUrl: string | null = null;
      if (input.photo_url) {
        const photo = checkPhotoUrl(input.photo_url, ctx);
        if ("error" in photo) return { ok: false, message: photo.error };
        receiptUrl = photo.url;
      }
      const receiptType = input.receipt_type === "Receipt" ? "Receipt" : "Maintenance Invoice";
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
      const logged = `Logged. New expense id: ${data.id}, amount: $${data.amount}, date: ${data.date}.`;
      if (!receiptUrl) return { ok: true, message: logged };
      // Same label and filing as the app's own expense form.
      const { error: docError } = await supabaseAuthed.from("documents").insert({
        type: receiptType,
        label: `${data.note || data.category || "Expense"} Invoice`,
        photo_url: receiptUrl,
        system_id: data.system_id ?? null,
        expense_id: data.id,
      });
      if (docError) return { ok: true, message: `${logged} But its receipt photo couldn't be saved: ${docError.message}` };
      return { ok: true, message: `${logged} Receipt photo saved with it.` };
    }

    if (name === "update_task") {
      const taskId = String(input.task_id || "").trim();
      if (!taskId) return { ok: false, message: "task_id is required." };
      const built = buildPatch(input, {
        title: { column: "title", kind: "text", required: true },
        due_date: { column: "due_date", kind: "date", required: true },
        recurrence: { column: "recurrence", kind: "text" },
        system_id: { column: "system_id", kind: "text" },
      });
      if ("error" in built) return { ok: false, message: built.error };
      const { patch } = built;
      if (patch.recurrence && !VALID_RECURRENCES.includes(String(patch.recurrence))) {
        return { ok: false, message: `"${patch.recurrence}" isn't a valid recurrence.` };
      }
      if (Object.keys(patch).length === 0) return { ok: false, message: "Nothing to change: pass at least one field." };
      const { data, error } = await updateById(supabaseAuthed, "tasks", taskId, patch);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No task found with id "${taskId}".` };
      return {
        ok: true,
        message: `Updated task "${data.title}": due ${data.due_date}, ${data.recurrence ? `repeats ${data.recurrence}` : "one-time"}${data.system_id ? `, system ${data.system_id}` : ", general"}.`,
      };
    }

    if (name === "delete_task") {
      const taskId = String(input.task_id || "").trim();
      if (!taskId) return { ok: false, message: "task_id is required." };
      const { data, error } = await deleteById(supabaseAuthed, "tasks", taskId);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No task found with id "${taskId}".` };
      return { ok: true, message: `Deleted task "${data.title}".` };
    }

    if (name === "list_expenses") {
      const { data, error } = await supabaseAuthed.from("expenses").select("*").order("date", { ascending: false });
      if (error) return { ok: false, message: error.message };
      if (!data || data.length === 0) return { ok: true, message: "No expenses logged yet." };
      const lines = data.map((e: Record<string, unknown>) => {
        const parts = [`id: ${e.id}`, `amount: $${e.amount}`, `date: ${e.date}`];
        if (e.category) parts.push(`category: ${e.category}`);
        if (e.note) parts.push(`note: ${e.note}`);
        if (e.vendor) parts.push(`vendor: ${e.vendor}`);
        if (e.system_id) parts.push(`system_id: ${e.system_id}`);
        return `- ${parts.join(", ")}`;
      });
      return { ok: true, message: lines.join("\n") };
    }

    if (name === "update_expense") {
      const expenseId = String(input.expense_id || "").trim();
      if (!expenseId) return { ok: false, message: "expense_id is required." };
      const built = buildPatch(input, {
        amount: { column: "amount", kind: "number", required: true },
        date: { column: "date", kind: "date", required: true },
        category: { column: "category", kind: "text" },
        note: { column: "note", kind: "text" },
        vendor: { column: "vendor", kind: "text" },
        system_id: { column: "system_id", kind: "text" },
      });
      if ("error" in built) return { ok: false, message: built.error };
      const { patch } = built;
      if (Object.keys(patch).length === 0) return { ok: false, message: "Nothing to change: pass at least one field." };
      const { data, error } = await updateById(supabaseAuthed, "expenses", expenseId, patch);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No expense found with id "${expenseId}".` };
      return { ok: true, message: `Updated expense ${data.id}: $${data.amount} on ${data.date}${data.note ? ` (${data.note})` : ""}.` };
    }

    if (name === "delete_expense") {
      const expenseId = String(input.expense_id || "").trim();
      if (!expenseId) return { ok: false, message: "expense_id is required." };
      const { data, error } = await deleteById(supabaseAuthed, "expenses", expenseId);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No expense found with id "${expenseId}".` };
      return { ok: true, message: `Deleted the $${data.amount} expense from ${data.date}${data.note ? ` (${data.note})` : ""}.` };
    }

    if (name === "update_system") {
      const systemId = String(input.system_id || "").trim();
      if (!systemId) return { ok: false, message: "system_id is required." };
      const built = buildPatch(input, {
        category: { column: "category", kind: "text", required: true },
        brand: { column: "brand", kind: "text" },
        model: { column: "model", kind: "text" },
        serial_number: { column: "serial_number", kind: "text" },
        location: { column: "location", kind: "text" },
        purchase_date: { column: "purchase_date", kind: "date" },
        purchase_price: { column: "purchase_price", kind: "number" },
        expected_life_years: { column: "expected_life_years", kind: "integer" },
        replacement_cost: { column: "replacement_cost", kind: "number" },
        warranty_expiration: { column: "warranty_expiration", kind: "date" },
        filter_size: { column: "filter_size", kind: "text" },
        photo_url: { column: "photo_url", kind: "text" },
      });
      if ("error" in built) return { ok: false, message: built.error };
      const { patch } = built;
      if (patch.category && !VALID_SYSTEM_CATEGORIES.includes(String(patch.category))) {
        return { ok: false, message: `"${patch.category}" isn't a valid system category.` };
      }
      if (patch.photo_url) {
        const photo = checkPhotoUrl(patch.photo_url, ctx);
        if ("error" in photo) return { ok: false, message: photo.error };
      }
      if (Object.keys(patch).length === 0) return { ok: false, message: "Nothing to change: pass at least one field." };
      const { data, error } = await updateById(supabaseAuthed, "systems", systemId, patch);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No system found with id "${systemId}".` };
      return { ok: true, message: `Updated ${describeSystemRow(data)} (${Object.keys(patch).join(", ")}).` };
    }

    if (name === "delete_system") {
      const systemId = String(input.system_id || "").trim();
      if (!systemId) return { ok: false, message: "system_id is required." };
      // Read before deleting: the database unlinks these (on delete set null)
      // once the system is gone, so they couldn't be found by system after.
      const [{ data: docs }, { data: openTasks }] = await Promise.all([
        input.delete_documents === true
          ? supabaseAuthed.from("documents").select("*").eq("system_id", systemId)
          : Promise.resolve({ data: [] }),
        input.delete_open_tasks === true
          ? supabaseAuthed.from("tasks").select("*").eq("system_id", systemId).eq("completed", false)
          : Promise.resolve({ data: [] }),
      ]);
      const { data, error } = await deleteById(supabaseAuthed, "systems", systemId);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No system found with id "${systemId}".` };

      let failed = 0;
      for (const doc of docs ?? []) {
        const { error: docError } = await supabaseAuthed.from("documents").delete().eq("id", doc.id);
        if (docError) failed += 1;
        else await removeStoredPhoto(supabaseAuthed, doc.photo_url);
      }
      for (const task of openTasks ?? []) {
        const { error: taskError } = await supabaseAuthed.from("tasks").delete().eq("id", task.id);
        if (taskError) failed += 1;
      }
      const removed = [
        (docs ?? []).length ? `${(docs ?? []).length} document(s)` : "",
        (openTasks ?? []).length ? `${(openTasks ?? []).length} open task(s)` : "",
      ].filter(Boolean);
      return {
        ok: true,
        message:
          `Deleted ${describeSystemRow(data)}.` +
          (removed.length ? ` Also deleted ${removed.join(" and ")}.` : "") +
          (failed ? ` ${failed} linked item(s) couldn't be deleted and were kept as general items.` : "") +
          " Anything else linked to it was kept as general (not tied to a system).",
      };
    }

    if (name === "list_documents") {
      const { data, error } = await supabaseAuthed.from("documents").select("*").order("created_at", { ascending: true });
      if (error) return { ok: false, message: error.message };
      if (!data || data.length === 0) return { ok: true, message: "No documents saved yet." };
      const lines = data.map((d: Record<string, unknown>) => {
        const parts = [`id: ${d.id}`, `type: ${d.type}`, `label: ${d.label}`];
        if (d.system_id) parts.push(`system_id: ${d.system_id}`);
        if (d.expense_id) parts.push(`receipt for expense_id: ${d.expense_id}`);
        return `- ${parts.join(", ")}`;
      });
      return { ok: true, message: lines.join("\n") };
    }

    if (name === "add_document") {
      const photo = checkPhotoUrl(input.photo_url, ctx);
      if ("error" in photo) return { ok: false, message: photo.error };
      const type = String(input.type || "");
      if (!VALID_DOCUMENT_TYPES.includes(type)) return { ok: false, message: `"${type}" isn't a valid document type.` };
      let systemId = input.system_id ? String(input.system_id) : null;
      let taskId: string | null = null;
      let expenseIdForDoc: string | null = null;
      let label = String(input.label || "").trim();
      if (input.expense_id) {
        const expenseId = String(input.expense_id);
        const { data: expense, error: expenseError } = await supabaseAuthed.from("expenses").select("*").eq("id", expenseId).maybeSingle();
        if (expenseError) return { ok: false, message: expenseError.message };
        if (!expense) return { ok: false, message: `No expense found with id "${expenseId}".` };
        systemId = systemId ?? expense.system_id ?? null;
        taskId = expense.task_id ?? null;
        expenseIdForDoc = expense.id;
        if (!label) label = `${expense.note || expense.category || "Expense"} Invoice`;
      }
      if (!label) return { ok: false, message: "label is required (unless expense_id is given)." };
      const { data, error } = await supabaseAuthed
        .from("documents")
        .insert({ type, label, photo_url: photo.url, system_id: systemId, task_id: taskId, expense_id: expenseIdForDoc })
        .select()
        .single();
      if (error) return { ok: false, message: error.message };
      return {
        ok: true,
        message: `Saved document "${data.label}" (${data.type}), id: ${data.id}${data.expense_id ? `, as the receipt for expense ${data.expense_id}` : ""}${data.system_id ? `, on system ${data.system_id}` : ", as a general document"}.`,
      };
    }

    if (name === "update_document") {
      const documentId = String(input.document_id || "").trim();
      if (!documentId) return { ok: false, message: "document_id is required." };
      const built = buildPatch(input, {
        label: { column: "label", kind: "text", required: true },
        type: { column: "type", kind: "text", required: true },
        system_id: { column: "system_id", kind: "text" },
        photo_url: { column: "photo_url", kind: "text", required: true },
      });
      if ("error" in built) return { ok: false, message: built.error };
      const { patch } = built;
      if (patch.type && !VALID_DOCUMENT_TYPES.includes(String(patch.type))) {
        return { ok: false, message: `"${patch.type}" isn't a valid document type.` };
      }
      // The old photo's file is left in storage, same as editing a document
      // in the app: it may still be used elsewhere.
      if (patch.photo_url) {
        const photo = checkPhotoUrl(patch.photo_url, ctx);
        if ("error" in photo) return { ok: false, message: photo.error };
      }
      if (Object.keys(patch).length === 0) return { ok: false, message: "Nothing to change: pass at least one field." };
      const { data, error } = await updateById(supabaseAuthed, "documents", documentId, patch);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No document found with id "${documentId}".` };
      return { ok: true, message: `Updated document "${data.label}" (${Object.keys(patch).join(", ")}).` };
    }

    return { ok: false, message: `Unknown tool "${name}".` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Unknown error" };
  }
}
