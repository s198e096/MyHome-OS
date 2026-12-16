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

// Same table as RECURRENCE_STEP in mobile/src/lib/forecast.js — duplicated
// for the same reason as VALID_SYSTEM_CATEGORIES above (this Deno function
// can't import from the Expo app's bundle).
const RECURRENCE_STEP: Record<string, { days?: number; months?: number }> = {
  daily: { days: 1 },
  weekly: { days: 7 },
  monthly: { months: 1 },
  quarterly: { months: 3 },
  semiannually: { months: 6 },
  annually: { months: 12 },
};

// Port of advanceDueDate in mobile/src/lib/forecast.js: the due date one
// repeat after `dateStr`, calendar-based and clamped to the target month's
// length (so Jan 31 + monthly lands on Feb 28, not spills into March).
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

// Port of nextDueAfterCompletion in mobile/src/lib/forecast.js: normally one
// period after the task's own due date, but if that would still be in the
// past (the task sat overdue through several of its own periods), one
// period after the actual completion date instead — so one real completion
// clears every missed instance at once.
function nextDueAfterCompletion(dueDate: string, recurrence: string, completedOn: string): string | null {
  const next = advanceDueDate(dueDate, recurrence);
  if (next && completedOn && next <= completedOn) return advanceDueDate(completedOn, recurrence);
  return next;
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

      const { data: task, error: fetchError } = await admin
        .from("tasks")
        .select("*")
        .eq("id", taskId)
        .eq("user_id", userId)
        .maybeSingle();
      if (fetchError) return { ok: false, message: fetchError.message };
      if (!task) return { ok: false, message: `No task found with id "${taskId}".` };

      const { error: updateError } = await admin
        .from("tasks")
        .update({ completed: true, completed_date: completedDate, reopened_at: null })
        .eq("id", taskId);
      if (updateError) return { ok: false, message: updateError.message };

      if (task.recurrence) {
        const nextDueDate = nextDueAfterCompletion(task.due_date, task.recurrence, completedDate);
        if (nextDueDate) {
          const { error: insertError } = await admin.from("tasks").insert({
            user_id: userId,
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
