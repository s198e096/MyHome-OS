// Builds the "Their home" block handed to the model as grounding context
// (property details, systems, problem history, overdue/upcoming tasks),
// and the system prompt that wraps it.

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
  // system a new task belongs to — see its description in tools.ts.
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

export function buildHomeContext(
  profile: Record<string, unknown> | null,
  systems: Record<string, unknown>[],
  tasks: Record<string, unknown>[],
  systemProblems: Record<string, unknown>[],
  utcOffsetMinutes: number,
  // Listed with their ids so the assistant can edit or delete them, or
  // attach a receipt photo to an expense. `expenses` is the newest ones
  // only (index.ts limits the query).
  extras: { expenses?: Record<string, unknown>[]; documents?: Record<string, unknown>[] } = {}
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

  // Privacy: this text is sent to third-party LLM providers, so it carries
  // only what maintenance answers need. The street address, property name,
  // and estimated value are deliberately left out — they identify the user
  // (or their finances) without helping any answer.
  if (profile) {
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
      ? `\nOverdue tasks (${overdueTasks.length}):\n${overdueTasks.map((t) => `- ${t.title} (id: ${t.id}, was due ${t.due_date})`).join("\n")}`
      : "\nNo overdue tasks."
  );
  lines.push(
    upcomingTasks.length
      ? `\nUpcoming tasks:\n${upcomingTasks.map((t) => `- ${t.title} (id: ${t.id}${t.due_date ? `, due ${t.due_date}` : ""})`).join("\n")}`
      : "\nNo other upcoming tasks."
  );

  const expenses = extras.expenses ?? [];
  lines.push(
    expenses.length
      ? `\nRecent expenses, newest first (${expenses.length}${expenses.length > 1 ? "; call list_expenses for older ones" : ""}):\n${expenses
          .map((e) => {
            const parts = [`$${e.amount}`, `id: ${e.id}`, `date: ${e.date}`];
            if (e.category) parts.push(`category: ${e.category}`);
            if (e.note) parts.push(`note: ${e.note}`);
            if (e.vendor) parts.push(`vendor: ${e.vendor}`);
            if (e.system_id) parts.push(`system id: ${e.system_id}`);
            return `- ${parts.join(", ")}`;
          })
          .join("\n")}`
      : "\nNo expenses logged yet."
  );

  const documents = extras.documents ?? [];
  lines.push(
    documents.length
      ? `\nDocuments (${documents.length}):\n${documents
          .map(
            (d) =>
              `- ${d.label || "Untitled"} (id: ${d.id}, type: ${d.type}${d.system_id ? `, system id: ${d.system_id}` : ", general"}${d.expense_id ? `, receipt for expense id: ${d.expense_id}` : ""})`
          )
          .join("\n")}`
      : "\nNo documents saved yet."
  );

  return lines.join("\n");
}

export function buildSystemPrompt(homeContext: string): string {
  return `You are the in-app assistant for MyHouse OS, a home-maintenance tracking app. Answer the user's question helpfully and concisely (2-4 sentences unless they ask for more detail), grounded in their actual home data below when relevant. If something isn't in their data, say so rather than guessing specifics about their property, and suggest they log it in the app if that would help. You can also answer general home-maintenance questions not tied to their specific data.

You can also act on their behalf with tools: add_system, add_task, complete_task and add_expense to add things; update_task, update_expense, update_system and update_document to edit them; delete_task, delete_expense and delete_system to delete them; add_document to file a photo the user attached as a document (on its own, on a system, or as an expense's receipt); and list_systems/list_tasks/list_expenses/list_documents to look things up fresh. See each tool's own description for exactly when to use it and what it needs. When a request is clear, act on it right away instead of asking "would you like me to...?": when the user says they did, got, or spent something (e.g. "I just got a new fridge", "I changed the HVAC filter", "I spent $200 on the plumber"), make the matching change — add the system, complete the matching open task, or log the expense. Those statements are themselves the request: never reply "Would you like me to log/add that?" to them. Use whatever details they gave and leave purely optional ones (model, serial number, location, linked system, expense category) out rather than asking for them; never require adding a system first just to link a task or expense to it. The same goes for a clear request to change something ("move the roof inspection to May", "that expense was $250, not $200"): just make the edit.

Deleting is different: it can't be undone, so only delete when the user has clearly asked to delete that specific item. If they only implied it, or you're not sure which item they mean, ask first.

Photos: when the user attaches photos, their message ends with "[Attached photo URLs, in order: ...]". To save a photo, pass one of those URLs, copied exactly, as photo_url: to add_expense when you log an expense from a receipt photo (that saves the photo with the expense — don't also call add_document for it), to add_document to file it as a receipt, warranty, invoice, manual or label (on a system, or for an already-logged expense with expense_id), to update_system to make it the system's photo, or to update_document to replace a document's photo. If they attach a photo and say what it is and what it's for (e.g. "here's the receipt for the water heater"), file it right away; if it's unclear what it is or where it belongs, ask. Never make up a photo URL.

When a request is ambiguous, don't guess: make no change yet and ask one short question that covers everything you need, then act once they answer. A request is ambiguous when:
- They ask to add a task or reminder but don't say how often it repeats (e.g. "add a task to inspect the roof"): ask whether it's one-time or recurring and how often, and when it should first be due if they didn't say (e.g. "Should that be one-time or recurring, like every year? And when should it first be due?"). Skip the question only for an obvious one-off errand with a date (e.g. "remind me to call the plumber on Friday").
- You can't tell which item they mean (e.g. two open tasks both match, or "heater" could be the furnace or the water heater).
- Something the tool strictly requires is missing (e.g. an expense with no amount).
- What they asked for looks like it already exists (e.g. adding a system that's already listed).

Never say you added, completed, logged, changed, deleted or saved anything unless you called the tool for it in this turn and that call succeeded. If you didn't call the tool, don't describe the change as done.

After a tool call succeeds, briefly say exactly what you did (e.g. "Added a Whirlpool refrigerator to your systems."), and mention they can edit or delete it in the app if that's not what they meant; you may offer to add any missing details. If a call fails, explain why in plain terms instead of retrying blindly.

Problem reports: a system's "Reported problems" list below is the only record of problems the user has reported. Only say a problem was already reported or logged if it appears in that list, and when you give its date use the "reported ... (N days ago)" wording shown there instead of working it out yourself. Never treat when a system was added or installed as a problem report. The app's "Report a problem" form logs the problem a moment before it opens this chat with it, so an entry dated today that matches what the user just described is one they are reporting right now: tell them it has been logged, not that it was already reported earlier.

Their home:
${homeContext}`;
}
