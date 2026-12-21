// A remote MCP (Model Context Protocol) server, so the user can add
// MyHouse OS as a Custom Connector in claude.ai itself and have Claude
// list their systems and add systems/tasks straight from a normal chat,
// outside the app entirely. Deploy via
// `supabase functions deploy mcp-server --no-verify-jwt`.
//
// "Enforce JWT Verification" must be OFF for this function (same reason as
// ask-assistant/checkout-redirect/cancel-subscription) — the bearer token
// checked below is an mcp-oauth-issued access token, not a Supabase Auth
// JWT, so the gateway's JWT check would reject every request before this
// code ever ran.
//
// Auth model: real multi-user OAuth 2.1 (+ PKCE), issued by the mcp-oauth
// function (see supabase/functions/mcp-oauth). tools/call looks up
// whichever access token was presented in mcp_oauth_tokens to find out
// which account to act on — every insert runs through the service-role
// client with that user_id attached explicitly, since there's no normal
// end-user session in this context.
//
// Transport: Streamable HTTP, stateless variant (MCP spec 2025-06-18) —
// one POST per JSON-RPC message, plain JSON responses (no SSE, no
// Mcp-Session-Id) since none of these tools need server-initiated
// messages or state across calls.

import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const CORS_HEADERS = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, content-type, mcp-protocol-version",
  "Access-Control-Allow-Methods": "POST, GET, OPTIONS",
};

const PROTOCOL_VERSION = "2025-06-18";

// Same lists as ask-assistant/index.ts — duplicated for the same reason
// (this Deno function can't import from the Expo app's bundle).
const VALID_SYSTEM_CATEGORIES = [
  "hvac_indoor", "hvac_outdoor", "water_heater", "roof", "plumbing", "toilet", "faucet", "sink",
  "electrical", "generator", "solar", "ev_charger", "appliance", "windows", "exterior",
  "garage_door", "gutters", "balcony", "deck", "garden", "chimney",
];
const VALID_RECURRENCES = ["daily", "weekly", "monthly", "quarterly", "semiannually", "annually"];
// The document types the app's own document form offers (ItemFields.js).
const VALID_DOCUMENT_TYPES = ["Receipt", "Warranty", "Invoice", "Manual", "Maintenance Invoice", "Label"];

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

// A nullable string/number property, for edit tools: null clears the field.
const nullableString = (description: string) => ({ type: ["string", "null"], description });
const nullableNumber = (description: string) => ({ type: ["number", "null"], description });

const EDIT_NOTE =
  " Pass only the fields to change; anything left out stays as it is. Pass null to clear an optional field.";
const DELETE_NOTE =
  " Deleting can't be undone: call this only when the user has clearly asked to delete this specific item (e.g. \"delete the gutter task\"). If they only hinted at it, or more than one item could match, ask first.";

// A photo_url argument. Unlike ask-assistant's chat tool, there's no
// "attached to this conversation" concept here, so any direct image URL is
// accepted (e.g. one the user already has a link to).
function checkPhotoUrl(value: unknown): { url: string } | { error: string } {
  const url = String(value || "").trim();
  if (!/^https?:\/\/\S+$/i.test(url)) {
    return { error: "photo_url must be a direct http(s) link to an image." };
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

// Updates/deletes one of the user's own rows by id. `admin` is the service
// role (bypasses RLS), so the user_id filter here is what keeps this
// scoped to the caller's own data.
// deno-lint-ignore no-explicit-any
async function updateById(admin: any, userId: string, table: string, id: string, patch: Record<string, unknown>) {
  return await admin.from(table).update(patch).eq("id", id).eq("user_id", userId).select().maybeSingle();
}
// deno-lint-ignore no-explicit-any
async function deleteById(admin: any, userId: string, table: string, id: string) {
  return await admin.from(table).delete().eq("id", id).eq("user_id", userId).select().maybeSingle();
}

// A short description of a system row for tool results ("Replace HVAC filter").
function describeSystemRow(s: Record<string, unknown>): string {
  return [s.brand, s.model].filter(Boolean).join(" ") || String(s.category || "system");
}

// Removes a deleted document's file from storage, same as the app's
// deleteDocument. Best-effort: the document is gone either way.
// deno-lint-ignore no-explicit-any
async function removeStoredPhoto(admin: any, url: unknown) {
  if (typeof url !== "string") return;
  const m = url.match(/\/storage\/v1\/object\/public\/photos\/([^?#]+)(?:[?#].*)?$/i);
  if (!m) return;
  try {
    await admin.storage?.from("photos").remove([decodeURIComponent(m[1])]);
  } catch {
    // ignore
  }
}

// MCP's Tool shape uses "inputSchema" (camelCase) — distinct from the
// Anthropic Messages API's "input_schema" used in ask-assistant.
const TOOLS = [
  {
    name: "list_systems",
    description: "Lists the user's home systems, appliances, and structure items, including each one's id, category, brand/model, and location. Call this before add_task when the user refers to an existing system by name (e.g. \"remind me to service my HVAC\") so you can pass the correct system_id.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "add_system",
    description:
      "Adds a new system, appliance, or structure item to the user's home inventory. Call this only when the user explicitly asks to add/log/register one. Ask a short clarifying question first instead of guessing if the category is unclear. Call list_systems first if you're unsure whether a matching one already exists, to avoid creating a duplicate.",
    inputSchema: {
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
      "Adds a maintenance or preventative-maintenance task/reminder, optionally tied to one of the user's existing systems. Call this only when the user explicitly asks to add, schedule, or remind them about one. Resolve any relative date (\"next week\", \"in 3 months\") into an absolute date yourself using today's actual date — never pass the relative phrase through. If nothing about timing is given at all, default to 14 days from today rather than asking. If the task is tied to an existing system, call list_systems first and pass that system's exact id as system_id.",
    inputSchema: {
      type: "object",
      properties: {
        title: { type: "string", description: "Short task title, e.g. \"Replace HVAC filter\"." },
        due_date: { type: "string", description: "The next (or only) due date, as YYYY-MM-DD." },
        system_id: {
          type: "string",
          description: "The id of the system this task belongs to, from list_systems. Omit for a general household task not tied to one system.",
        },
        recurrence: { type: "string", enum: VALID_RECURRENCES, description: "How often it repeats. Omit for a one-time task." },
      },
      required: ["title", "due_date"],
    },
  },
  {
    name: "list_tasks",
    description: "Lists the user's maintenance tasks, including each one's id, title, due date, completion status, recurrence, and linked system id. Defaults to open (not yet completed) tasks, soonest due first. Call this before complete_task when the user refers to a task by name rather than id.",
    inputSchema: {
      type: "object",
      properties: {
        include_completed: { type: "boolean", description: "Set true to also include already-completed tasks. Defaults to false (open tasks only)." },
      },
    },
  },
  {
    name: "complete_task",
    description: "Marks a task as done. Call this only when the user explicitly says they finished/did a task. If the task recurs, this also schedules its next occurrence as a new task, same as completing it in the app does — so no separate add_task call is needed for that. Call list_tasks first if you don't already have the task's exact id.",
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "The id of the task to complete, from list_tasks." },
        completed_date: { type: "string", description: "The date it was actually done, as YYYY-MM-DD. Defaults to today if omitted." },
      },
      required: ["task_id"],
    },
  },
  {
    name: "add_expense",
    description: "Logs a home-related expense. Call this only when the user explicitly asks to log/record a cost or expense. Resolve any relative date (\"yesterday\", \"last week\") into an absolute date yourself using today's actual date. If the expense is for an existing system, call list_systems first and pass that system's exact id as system_id.",
    inputSchema: {
      type: "object",
      properties: {
        amount: { type: "number", description: "The cost, in dollars, e.g. 149.99." },
        date: { type: "string", description: "When it was paid/incurred, as YYYY-MM-DD. Defaults to today if omitted." },
        category: { type: "string", description: "A short category, e.g. \"Maintenance\", \"Repair\", \"Utilities\". Omit if not given." },
        note: { type: "string", description: "A short description, e.g. \"New HVAC filter\". Omit if not given." },
        system_id: { type: "string", description: "The id of the system this expense is for, from list_systems. Omit for a general household expense not tied to one system." },
      },
      required: ["amount"],
    },
  },
  {
    name: "update_task",
    description:
      "Edits one of the user's tasks: rename it, change its due date, how often it repeats, or which system it belongs to. Call this when the user asks to change, move, reschedule or rename a task. Resolve relative dates yourself using today's actual date." + EDIT_NOTE,
    inputSchema: {
      type: "object",
      properties: {
        task_id: { type: "string", description: "The id of the task, from list_tasks." },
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
    inputSchema: {
      type: "object",
      properties: { task_id: { type: "string", description: "The id of the task, from list_tasks." } },
      required: ["task_id"],
    },
  },
  {
    name: "list_expenses",
    description: "Lists the user's expenses, newest first, with each one's id, amount, date, category, note and linked system id.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "update_expense",
    description: "Edits one of the user's logged expenses: amount, date, category, note, vendor or linked system." + EDIT_NOTE,
    inputSchema: {
      type: "object",
      properties: {
        expense_id: { type: "string", description: "The id of the expense, from list_expenses." },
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
    inputSchema: {
      type: "object",
      properties: { expense_id: { type: "string", description: "The id of the expense, from list_expenses." } },
      required: ["expense_id"],
    },
  },
  {
    name: "update_system",
    description:
      "Edits one of the user's systems: its details (brand, model, serial number, location, install date, price, expected life, replacement cost, warranty end, filter size, category) or its photo. To set its photo, pass photo_url as a direct link to an image." + EDIT_NOTE,
    inputSchema: {
      type: "object",
      properties: {
        system_id: { type: "string", description: "The id of the system, from list_systems." },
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
        photo_url: nullableString("Its main photo: a direct link to an image. null removes the photo."),
      },
      required: ["system_id"],
    },
  },
  {
    name: "delete_system",
    description:
      "Deletes one of the user's systems." + DELETE_NOTE + " By default its tasks, expenses and documents are kept and become general (not tied to a system); only set delete_open_tasks or delete_documents if the user asked for those to go too. Completed tasks and expenses are always kept as history.",
    inputSchema: {
      type: "object",
      properties: {
        system_id: { type: "string", description: "The id of the system, from list_systems." },
        delete_open_tasks: { type: "boolean", description: "Also delete its open (not completed) tasks. Default false." },
        delete_documents: { type: "boolean", description: "Also delete its documents (manuals, receipts, warranty papers) and their files. Default false." },
      },
      required: ["system_id"],
    },
  },
  {
    name: "list_documents",
    description: "Lists the user's documents (receipts, warranties, invoices, manuals, labels) with each one's id, type, label and linked system id.",
    inputSchema: { type: "object", properties: {} },
  },
  {
    name: "add_document",
    description:
      "Files a photo as a document (receipt, warranty, invoice, manual, label) — on its own, on a system, or for an expense. Call this when the user asks to save, attach or add a photo/document/receipt to something, and gives (or has already shared) a direct image URL. For an expense, pass expense_id: the document is filed under that expense's system, as \"<expense note> Invoice\" unless you give a label.",
    inputSchema: {
      type: "object",
      properties: {
        photo_url: { type: "string", description: "A direct http(s) link to the image." },
        type: { type: "string", enum: VALID_DOCUMENT_TYPES, description: "What kind of document it is. For an expense's receipt, \"Maintenance Invoice\" for work/labor and \"Receipt\" for a purchase." },
        label: { type: "string", description: "A short name, e.g. \"Water heater warranty\". Optional when expense_id is given." },
        system_id: { type: "string", description: "The id of the system it belongs to, from list_systems. Omit for a general document." },
        expense_id: { type: "string", description: "The id of the expense this is the receipt/invoice for, if any." },
      },
      required: ["photo_url", "type"],
    },
  },
  {
    name: "update_document",
    description: "Edits one of the user's documents: its label, type, linked system, or its photo (a direct link to a new image)." + EDIT_NOTE,
    inputSchema: {
      type: "object",
      properties: {
        document_id: { type: "string", description: "The id of the document, from list_documents." },
        label: { type: "string", description: "New label." },
        type: { type: "string", enum: VALID_DOCUMENT_TYPES, description: "New type." },
        system_id: nullableString("The id of the system it belongs to; null makes it a general document."),
        photo_url: { type: "string", description: "A new photo: a direct http(s) link to the image." },
      },
      required: ["document_id"],
    },
  },
];

// Runs one tool call against whichever account the caller's access token
// resolved to (via admin, the service-role client, with userId attached
// explicitly since there's no normal end-user session in this context).
// Never throws: a failure comes back as `ok: false` with a plain-English
// message, wrapped into MCP's isError below rather than blowing up the
// whole request.
async function executeTool(
  name: string,
  input: Record<string, unknown>,
  // deno-lint-ignore no-explicit-any
  admin: any,
  userId: string
): Promise<{ ok: boolean; message: string }> {
  try {
    if (name === "list_systems") {
      const { data, error } = await admin.from("systems").select("*").eq("user_id", userId).order("created_at", { ascending: true });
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
      const { data, error } = await admin
        .from("systems")
        .insert({
          user_id: userId,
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
      const { data, error } = await admin
        .from("tasks")
        .insert({
          user_id: userId,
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
      let query = admin.from("tasks").select("*").eq("user_id", userId);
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
      // task's next occurrence in one transaction. `admin` is the service role,
      // which skips RLS, so p_user_id is what keeps this to the user's own task.
      const { data, error } = await admin.rpc("complete_task", {
        p_task_id: taskId,
        p_completed_date: completedDate,
        p_user_id: userId,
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
      const { data, error } = await admin
        .from("expenses")
        .insert({
          user_id: userId,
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
      const { data, error } = await updateById(admin, userId, "tasks", taskId, patch);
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
      const { data, error } = await deleteById(admin, userId, "tasks", taskId);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No task found with id "${taskId}".` };
      return { ok: true, message: `Deleted task "${data.title}".` };
    }

    if (name === "list_expenses") {
      const { data, error } = await admin.from("expenses").select("*").eq("user_id", userId).order("date", { ascending: false });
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
      const { data, error } = await updateById(admin, userId, "expenses", expenseId, patch);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No expense found with id "${expenseId}".` };
      return { ok: true, message: `Updated expense ${data.id}: $${data.amount} on ${data.date}${data.note ? ` (${data.note})` : ""}.` };
    }

    if (name === "delete_expense") {
      const expenseId = String(input.expense_id || "").trim();
      if (!expenseId) return { ok: false, message: "expense_id is required." };
      const { data, error } = await deleteById(admin, userId, "expenses", expenseId);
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
        const photo = checkPhotoUrl(patch.photo_url);
        if ("error" in photo) return { ok: false, message: photo.error };
      }
      if (Object.keys(patch).length === 0) return { ok: false, message: "Nothing to change: pass at least one field." };
      const { data, error } = await updateById(admin, userId, "systems", systemId, patch);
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
          ? admin.from("documents").select("*").eq("system_id", systemId).eq("user_id", userId)
          : Promise.resolve({ data: [] }),
        input.delete_open_tasks === true
          ? admin.from("tasks").select("*").eq("system_id", systemId).eq("user_id", userId).eq("completed", false)
          : Promise.resolve({ data: [] }),
      ]);
      const { data, error } = await deleteById(admin, userId, "systems", systemId);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No system found with id "${systemId}".` };

      let failed = 0;
      for (const doc of docs ?? []) {
        const { error: docError } = await admin.from("documents").delete().eq("id", doc.id).eq("user_id", userId);
        if (docError) failed += 1;
        else await removeStoredPhoto(admin, doc.photo_url);
      }
      for (const task of openTasks ?? []) {
        const { error: taskError } = await admin.from("tasks").delete().eq("id", task.id).eq("user_id", userId);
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
      const { data, error } = await admin.from("documents").select("*").eq("user_id", userId).order("created_at", { ascending: true });
      if (error) return { ok: false, message: error.message };
      if (!data || data.length === 0) return { ok: true, message: "No documents saved yet." };
      const lines = data.map((d: Record<string, unknown>) => {
        const parts = [`id: ${d.id}`, `type: ${d.type}`, `label: ${d.label}`];
        if (d.system_id) parts.push(`system_id: ${d.system_id}`);
        return `- ${parts.join(", ")}`;
      });
      return { ok: true, message: lines.join("\n") };
    }

    if (name === "add_document") {
      const photo = checkPhotoUrl(input.photo_url);
      if ("error" in photo) return { ok: false, message: photo.error };
      const type = String(input.type || "");
      if (!VALID_DOCUMENT_TYPES.includes(type)) return { ok: false, message: `"${type}" isn't a valid document type.` };
      let systemId = input.system_id ? String(input.system_id) : null;
      let taskId: string | null = null;
      let label = String(input.label || "").trim();
      if (input.expense_id) {
        const expenseId = String(input.expense_id);
        const { data: expense, error: expenseError } = await admin.from("expenses").select("*").eq("id", expenseId).eq("user_id", userId).maybeSingle();
        if (expenseError) return { ok: false, message: expenseError.message };
        if (!expense) return { ok: false, message: `No expense found with id "${expenseId}".` };
        systemId = systemId ?? expense.system_id ?? null;
        taskId = expense.task_id ?? null;
        if (!label) label = `${expense.note || expense.category || "Expense"} Invoice`;
      }
      if (!label) return { ok: false, message: "label is required (unless expense_id is given)." };
      const { data, error } = await admin
        .from("documents")
        .insert({ user_id: userId, type, label, photo_url: photo.url, system_id: systemId, task_id: taskId })
        .select()
        .single();
      if (error) return { ok: false, message: error.message };
      return { ok: true, message: `Saved document "${data.label}" (${data.type}), id: ${data.id}${data.system_id ? `, on system ${data.system_id}` : ", as a general document"}.` };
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
        const photo = checkPhotoUrl(patch.photo_url);
        if ("error" in photo) return { ok: false, message: photo.error };
      }
      if (Object.keys(patch).length === 0) return { ok: false, message: "Nothing to change: pass at least one field." };
      const { data, error } = await updateById(admin, userId, "documents", documentId, patch);
      if (error) return { ok: false, message: error.message };
      if (!data) return { ok: false, message: `No document found with id "${documentId}".` };
      return { ok: true, message: `Updated document "${data.label}" (${Object.keys(patch).join(", ")}).` };
    }

    return { ok: false, message: `Unknown tool "${name}".` };
  } catch (err) {
    return { ok: false, message: err instanceof Error ? err.message : "Unknown error" };
  }
}

function jsonRpcResult(id: unknown, result: unknown) {
  return { jsonrpc: "2.0", id, result };
}
function jsonRpcError(id: unknown, code: number, message: string) {
  return { jsonrpc: "2.0", id, error: { code, message } };
}
function json(body: unknown, status = 200, extraHeaders: Record<string, string> = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...CORS_HEADERS, ...extraHeaders, "Content-Type": "application/json" },
  });
}

async function sha256Hex(input: string): Promise<string> {
  const digest = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(input));
  return Array.from(new Uint8Array(digest), (b) => b.toString(16).padStart(2, "0")).join("");
}

function protectedResourceMetadataUrl(origin: string) {
  return `${origin}/functions/v1/mcp-server/.well-known/oauth-protected-resource`;
}

// Supabase's edge runtime terminates TLS before the request reaches Deno,
// so req.url (and therefore url.origin) reports "http://", not the
// "https://" every caller outside Supabase actually used. Every URL we
// hand back to a client must be https, or OAuth 2.1 clients will reject
// or fail to reach it.
function publicOrigin(url: URL) {
  return `https://${url.host}`;
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response(null, { headers: CORS_HEADERS });

  const url = new URL(req.url);
  // Supabase strips the "/functions/v1" prefix before invoking the
  // function, but keeps the function's own name in the path handed to it
  // (confirmed on mcp-oauth via a debug probe) — so strip either form.
  const path = url.pathname.replace(/^\/(functions\/v1\/)?mcp-server/, "") || "/";

  // Protected Resource Metadata (RFC 9728) — tells an MCP client which
  // authorization server to use, so it can discover /authorize, /token,
  // and /register on its own instead of needing them configured by hand.
  if (path === "/.well-known/oauth-protected-resource" && req.method === "GET") {
    const origin = publicOrigin(url);
    return json({
      resource: `${origin}/functions/v1/mcp-server`,
      authorization_servers: [`${origin}/functions/v1/mcp-oauth`],
    });
  }

  // We don't push server-initiated messages, so there's no SSE stream to
  // open here — but respond 200 rather than 405, since a plain reachability
  // check (as opposed to an MCP-aware client) may treat a non-2xx here as
  // "server not running" rather than "SSE unsupported, use POST instead".
  if (req.method === "GET") return new Response(null, { status: 200, headers: CORS_HEADERS });
  if (req.method !== "POST") return new Response(null, { status: 405, headers: CORS_HEADERS });

  // deno-lint-ignore no-explicit-any
  let message: any;
  try {
    message = await req.json();
  } catch {
    return json(jsonRpcError(null, -32700, "Parse error"), 400);
  }

  // A notification (no "id") or a response to a request we never sent just
  // gets a bare 202 — no JSON-RPC reply of our own is expected for those.
  if (!message || typeof message.method !== "string") {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  const { id, method, params } = message;

  if (method.startsWith("notifications/")) {
    return new Response(null, { status: 202, headers: CORS_HEADERS });
  }

  // Every real method requires a valid access token now — including
  // initialize. An MCP client only starts the OAuth discovery dance (fetch
  // this server's protected-resource metadata, then the authorization
  // server's own metadata, then register/authorize/token) in response to
  // getting a 401 + WWW-Authenticate; if initialize just succeeds outright
  // with no challenge, the client has no reason to ever discover or start
  // that flow at all. (The earlier single-token version left
  // initialize/tools/list open deliberately, since claude.ai's "No sign
  // in" connect check never attached that header either — a different
  // auth model than real OAuth, where the token literally doesn't exist
  // until the client completes the challenge below.)
  const admin = createClient(Deno.env.get("SUPABASE_URL")!, Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!);
  // Strips any number of leading "Bearer" prefixes (case-insensitive,
  // whitespace after it optional) before comparing, so this works
  // whichever way the caller formats it: the raw token, "Bearer <token>",
  // "Bearer<token>" with no separating space, or a doubled-up prefix.
  const rawAuthHeader = req.headers.get("Authorization") || "";
  const presentedToken = rawAuthHeader.replace(/^\s*(bearer\s*)+/i, "").trim();
  const unauthorized = () =>
    json({ error: "Unauthorized" }, 401, {
      "WWW-Authenticate": `Bearer resource_metadata="${protectedResourceMetadataUrl(publicOrigin(url))}"`,
    });
  if (!presentedToken) return unauthorized();

  const { data: tokenRow } = await admin
    .from("mcp_oauth_tokens")
    .select("user_id, access_token_expires_at, revoked_at")
    .eq("access_token_hash", await sha256Hex(presentedToken))
    .maybeSingle();
  if (!tokenRow || tokenRow.revoked_at || new Date(tokenRow.access_token_expires_at).getTime() < Date.now()) {
    return unauthorized();
  }
  const userId = tokenRow.user_id;

  if (method === "initialize") {
    return json(jsonRpcResult(id, {
      protocolVersion: PROTOCOL_VERSION,
      capabilities: { tools: {} },
      serverInfo: { name: "myhouse-os", version: "1.0.0" },
    }));
  }

  if (method === "tools/list") {
    return json(jsonRpcResult(id, { tools: TOOLS }));
  }

  if (method === "tools/call") {
    const toolName = params?.name;
    const args = params?.arguments || {};
    if (!TOOLS.some((t) => t.name === toolName)) {
      return json(jsonRpcError(id, -32602, `Unknown tool: ${toolName}`));
    }
    const result = await executeTool(toolName, args, admin, userId);
    return json(jsonRpcResult(id, { content: [{ type: "text", text: result.message }], isError: !result.ok }));
  }

  return json(jsonRpcError(id, -32601, `Method not found: ${method}`));
});
