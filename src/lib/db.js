import { supabase } from "./supabase.js";

const rowToSystem = (r) => ({
  id: r.id,
  brand: r.brand || "",
  model: r.model || "",
  serial: r.serial_number || "",
  category: r.category,
  systemType: r.system_type || "",
  condition: r.condition || "",
  size: r.size || "",
  location: r.location,
  purchaseDate: r.purchase_date || "",
  purchasePrice: r.purchase_price,
  expectedLifeYears: r.expected_life_years,
  replacementCost: r.replacement_cost,
  warrantyExpiration: r.warranty_expiration || "",
  warrantyRegistered: r.warranty_registered ?? false,
  photoUrl: r.photo_url,
  filterSize: r.filter_size || "",
  archived: r.archived ?? false,
});

const rowToWarranty = (r) => ({
  id: r.id,
  systemId: r.system_id,
  type: r.warranty_type,
  expirationDate: r.expiration_date || "",
  estimated: r.estimated,
});

const warrantyToRow = (w) => ({
  system_id: w.systemId,
  warranty_type: w.type,
  expiration_date: w.expirationDate || null,
  estimated: !!w.estimated,
});

const systemToRow = (s) => ({
  brand: s.brand,
  model: s.model,
  serial_number: s.serial || null,
  category: s.category,
  system_type: s.systemType || null,
  condition: s.condition || null,
  size: s.size || null,
  location: s.location,
  purchase_date: s.purchaseDate || null,
  purchase_price: s.purchasePrice,
  expected_life_years: s.expectedLifeYears,
  replacement_cost: s.replacementCost,
  warranty_expiration: s.warrantyExpiration || null,
  warranty_registered: !!s.warrantyRegistered,
  photo_url: s.photoUrl || null,
  filter_size: s.filterSize || null,
  archived: !!s.archived,
});

const rowToTask = (r) => ({
  id: r.id,
  systemId: r.system_id,
  title: r.title,
  dueDate: r.due_date || "",
  completed: r.completed,
  completedDate: r.completed_date || "",
  duration: r.duration,
  difficulty: r.difficulty,
  reopenedAt: r.reopened_at ? new Date(r.reopened_at).getTime() : null,
  recurrence: r.recurrence || "",
  notes: r.notes || "",
});

const taskToRow = (t) => ({
  system_id: t.systemId || null,
  title: t.title,
  due_date: t.dueDate || null,
  completed: t.completed,
  completed_date: t.completedDate || null,
  duration: t.duration,
  difficulty: t.difficulty,
  reopened_at: t.reopenedAt ? new Date(t.reopenedAt).toISOString() : null,
  recurrence: t.recurrence || null,
  notes: t.notes || null,
});

const rowToExpense = (r) => ({
  id: r.id,
  systemId: r.system_id,
  taskId: r.task_id,
  amount: r.amount,
  date: r.date,
  category: r.category,
  note: r.note,
  partsCost: r.parts_cost,
  laborCost: r.labor_cost,
  diy: r.diy,
  timeSpentHours: r.time_spent_hours,
  vendor: r.vendor,
});

const expenseToRow = (e) => ({
  system_id: e.systemId || null,
  task_id: e.taskId || null,
  amount: e.amount,
  date: e.date,
  category: e.category,
  note: e.note,
  parts_cost: e.partsCost ?? null,
  labor_cost: e.laborCost ?? null,
  diy: e.diy ?? null,
  time_spent_hours: e.timeSpentHours ?? null,
  vendor: e.vendor || null,
});

const rowToDocument = (r) => ({
  id: r.id,
  systemId: r.system_id,
  taskId: r.task_id,
  type: r.type,
  label: r.label,
  photoUrl: r.photo_url,
});

const documentToRow = (d) => ({
  system_id: d.systemId || null,
  task_id: d.taskId || null,
  type: d.type,
  label: d.label,
  photo_url: d.photoUrl || null,
});

const rowToFurniture = (r) => ({
  id: r.id,
  name: r.name,
  room: r.room,
  value: r.value,
  note: r.note,
  photoUrl: r.photo_url,
});

const furnitureToRow = (f) => ({
  name: f.name,
  room: f.room,
  value: f.value,
  note: f.note,
  photo_url: f.photoUrl || null,
});

const rowToSystemProblem = (r) => ({
  id: r.id,
  systemId: r.system_id,
  description: r.description,
  createdAt: r.created_at,
});

const systemProblemToRow = (p) => ({
  system_id: p.systemId,
  description: p.description,
});

const rowToEnergyCheck = (r) => ({
  id: r.id,
  key: r.key,
  label: r.label,
  status: r.status,
  lastUpdated: r.last_updated,
});

const ENERGY_CHECK_SEEDS = [
  { key: "thermostat", label: "Programmable or smart thermostat in use" },
  { key: "door_window_gaps", label: "No visible gaps around doors or windows" },
  { key: "attic_insulation", label: "Attic insulation adequate for climate" },
  { key: "water_heater_temp", label: "Water heater set at or below 120°F" },
  { key: "led_bulbs", label: "Mostly LED bulbs" },
  { key: "duct_leaks", label: "Ducts sealed, no visible leaks" },
];

const rowToProfile = (r) => ({
  name: r.name,
  firstName: r.first_name || "",
  lastName: r.last_name || "",
  phone: r.phone || "",
  email: undefined, // comes from the auth session, not this table
  propertyName: r.property_name || "",
  address: r.address,
  propertyValue: r.property_value,
  propertyValueSource: r.property_value_source,
  bedrooms: r.bedrooms,
  bathrooms: r.bathrooms,
  yearBuilt: r.year_built,
  purchasePrice: r.purchase_price,
  // Read-only: populated by onboarding/property-lookup on mobile, not edited
  // from this app yet - just shown as feature chips when present.
  squareFootage: r.square_footage,
  lotSize: r.lot_size,
  propertyType: r.property_type,
  roofType: r.roof_type,
  heatingType: r.heating_type,
  coolingType: r.cooling_type,
  foundationType: r.foundation_type,
  exteriorType: r.exterior_type,
  hasGarage: r.has_garage,
  garageSpaces: r.garage_spaces,
  hasPool: r.has_pool,
  poolType: r.pool_type,
  hasFireplace: r.has_fireplace,
  hoaFee: r.hoa_fee,
  avatarType: r.avatar_type || "initials",
  avatarPhotoUrl: r.avatar_photo_url || "",
  plan: r.plan,
});

const profileToRow = (p) => ({
  name: p.name,
  first_name: p.firstName || null,
  last_name: p.lastName || null,
  phone: p.phone || null,
  property_name: p.propertyName || null,
  address: p.address,
  property_value: p.propertyValue ?? null,
  property_value_source: p.propertyValueSource || null,
  bedrooms: p.bedrooms ?? null,
  bathrooms: p.bathrooms ?? null,
  year_built: p.yearBuilt ?? null,
  purchase_price: p.purchasePrice ?? null,
  avatar_type: p.avatarType || null,
  avatar_photo_url: p.avatarPhotoUrl || null,
  plan: p.plan,
});

async function loadTable(table, mapper) {
  const { data, error } = await supabase.from(table).select("*").order("created_at", { ascending: true });
  if (error) throw error;
  return data.map(mapper);
}

async function insertRow(table, row, mapper) {
  const { data, error } = await supabase.from(table).insert(row).select().single();
  if (error) throw error;
  return mapper(data);
}

async function updateRow(table, id, row, mapper) {
  const { data, error } = await supabase.from(table).update(row).eq("id", id).select().single();
  if (error) throw error;
  return mapper(data);
}

async function deleteRow(table, id) {
  const { error } = await supabase.from(table).delete().eq("id", id);
  if (error) throw error;
}

// crypto.randomUUID() only exists in secure contexts (HTTPS or localhost),
// so it's unavailable when testing over a plain-HTTP LAN address like a phone
// hitting the dev server's network IP.
function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export async function uploadPhoto(file) {
  const {
    data: { user },
  } = await supabase.auth.getUser();
  const ext = file.name.includes(".") ? file.name.split(".").pop() : "jpg";
  const path = `${user.id}/${generateId()}.${ext}`;

  const { error } = await supabase.storage.from("photos").upload(path, file, { cacheControl: "3600" });
  if (error) throw error;

  return supabase.storage.from("photos").getPublicUrl(path).data.publicUrl;
}

export async function scanSystemLabel(photoUrls) {
  const { data, error } = await supabase.functions.invoke("scan-system-label", {
    body: { photoUrls: Array.isArray(photoUrls) ? photoUrls : [photoUrls] },
  });
  if (error) throw error;
  return data;
}

export async function scanWarrantyDocs({ receiptPhotoUrls, warrantyPhotoUrls, brand, model, category, purchaseDate }) {
  const { data, error } = await supabase.functions.invoke("scan-warranty-docs", {
    body: { receiptPhotoUrls, warrantyPhotoUrls, brand, model, category, purchaseDate },
  });
  if (error) throw error;
  return data;
}

export async function createCheckoutSession(planId) {
  const { data, error } = await supabase.functions.invoke("create-checkout-session", {
    body: { planId, origin: window.location.origin },
  });
  if (error) throw error;
  return data.url;
}

export async function createReportCheckoutSession(reportType) {
  const { data, error } = await supabase.functions.invoke("create-checkout-session", {
    body: { reportType, origin: window.location.origin },
  });
  if (error) throw await describeFunctionError(error);
  return data.url;
}

const rowToReportPurchase = (r) => ({
  id: r.id,
  reportType: r.report_type,
  purchasedAt: r.purchased_at,
  expiresAt: r.expires_at,
});

// The signed-in user's report purchases, newest first (read-only: only the
// Stripe webhook can write to this table).
export async function loadReportPurchases() {
  const { data, error } = await supabase.from("report_purchases").select("*").order("purchased_at", { ascending: false });
  if (error) throw error;
  return data.map(rowToReportPurchase);
}

export async function createPortalSession() {
  const { data, error } = await supabase.functions.invoke("create-portal-session", {
    body: { origin: window.location.origin },
  });
  if (error) throw error;
  return data.url;
}

// supabase-js reports every non-2xx reply from an edge function as one generic
// error and keeps the real reply in `error.context`. Pull the status and the
// function's own message out so the screen can say what actually went wrong.
async function describeFunctionError(error) {
  let detail = "";
  try {
    const body = await error.context.json();
    detail = body?.error || body?.message || JSON.stringify(body);
  } catch {
    // No readable reply body (e.g. the request never reached the function).
  }
  const err = new Error(detail || error?.message || "Request failed");
  err.status = error?.context?.status ?? null;
  err.detail = detail;
  err.network = error?.name === "FunctionsFetchError";
  return err;
}

// Checked before signup/email-change/phone-change so an address or number
// already in use gets a clear message instead of a confusing silent failure.
export async function checkSignupAvailability(email, phone) {
  const { data, error } = await supabase.functions.invoke("check-signup-availability", {
    body: { email: email || null, phone: phone || null },
  });
  if (error) throw error;
  return data;
}

// Permanently deletes the signed-in user's account server-side (cancels any
// Stripe subscription, purges uploaded files, deletes the auth user and, by
// cascade, every row owned by them), then drops the now-dead local session.
export async function deleteAccount() {
  const { error } = await supabase.functions.invoke("delete-account", {
    body: { confirm: "delete" },
  });
  if (error) throw await describeFunctionError(error);
  await supabase.auth.signOut({ scope: "local" });
}

// Saved via an edge function rather than a plain insert, since it also
// best-effort files a GitHub issue and sends a confirmation email.
export async function submitSupportMessage({ type, category, message, photoUrls = [] }) {
  const { error } = await supabase.functions.invoke("submit-support-message", {
    body: { type, category, message, photoUrls, appVersion: "web", platform: "web" },
  });
  if (error) throw await describeFunctionError(error);
}

// `actionsPerformed` lists which tools (if any) the assistant actually used
// this turn (e.g. ["add_system"]) - the caller refreshes systems/tasks from
// the server when it's non-empty, since those tools write to the database
// directly here, bypassing the usual add/update functions that keep local
// state in sync.
//
// `utcOffsetMinutes` tells the function which calendar day it is for this
// user (it runs in UTC), so "today"/"yesterday" in its answers match theirs.
export async function askAssistant(messages) {
  const { data, error } = await supabase.functions.invoke("ask-assistant", {
    body: { messages, utcOffsetMinutes: new Date().getTimezoneOffset() },
  });
  if (error) throw await describeFunctionError(error);
  return { reply: data.reply, actionsPerformed: data.actionsPerformed || [] };
}

// How much of the Free plan's AI allowance the signed-in user has used:
// questions asked in the last 24 hours (and when the oldest one frees up) and
// AI auto-fills used in total. Read-only - the edge functions write these
// rows, and only for Free accounts, so a paid account just comes back as zeros.
export async function loadAiUsage() {
  const { data, error } = await supabase.from("ai_usage").select("kind, used_at").order("used_at", { ascending: true });
  if (error) throw error;
  const DAY = 24 * 60 * 60 * 1000;
  const chat = data.filter((r) => r.kind === "chat" && new Date(r.used_at).getTime() > Date.now() - DAY);
  return {
    chatUsed: chat.length,
    chatResetsAt: chat.length ? new Date(new Date(chat[0].used_at).getTime() + DAY).toISOString() : null,
    fillUsed: data.filter((r) => r.kind === "fill").length,
  };
}

export async function loadEnergyChecks() {
  const { data, error } = await supabase.from("energy_checks").select("*").order("created_at", { ascending: true });
  if (error) throw error;
  if (data.length > 0) return data.map(rowToEnergyCheck);

  const { data: created, error: insertError } = await supabase
    .from("energy_checks")
    .insert(ENERGY_CHECK_SEEDS.map((c) => ({ ...c, status: "unknown" })))
    .select();
  if (insertError) throw insertError;
  return created.map(rowToEnergyCheck);
}

export async function updateEnergyCheckStatus(id, status) {
  const { data, error } = await supabase
    .from("energy_checks")
    .update({ status, last_updated: new Date().toISOString() })
    .eq("id", id)
    .select()
    .single();
  if (error) throw error;
  return rowToEnergyCheck(data);
}

export async function loadAllData() {
  const [systems, tasks, expenses, documents, furniture, warranties, systemProblems] = await Promise.all([
    loadTable("systems", rowToSystem),
    loadTable("tasks", rowToTask),
    loadTable("expenses", rowToExpense),
    loadTable("documents", rowToDocument),
    loadTable("furniture", rowToFurniture),
    loadTable("warranties", rowToWarranty).catch(() => []),
    loadTable("system_problems", rowToSystemProblem).catch(() => []),
  ]);
  return { systems, tasks, expenses, documents, furniture, warranties, systemProblems };
}

export const db = {
  systems: {
    add: (s) => insertRow("systems", systemToRow(s), rowToSystem),
    update: (id, patch) => updateRow("systems", id, systemToRow(patch), rowToSystem),
    remove: (id) => deleteRow("systems", id),
  },
  warranties: {
    add: (w) => insertRow("warranties", warrantyToRow(w), rowToWarranty),
    update: (id, patch) => updateRow("warranties", id, warrantyToRow(patch), rowToWarranty),
    remove: (id) => deleteRow("warranties", id),
  },
  systemProblems: {
    add: (p) => insertRow("system_problems", systemProblemToRow(p), rowToSystemProblem),
  },
  tasks: {
    add: (t) => insertRow("tasks", taskToRow(t), rowToTask),
    update: (id, patch) => updateRow("tasks", id, taskToRow(patch), rowToTask),
    setCompleted: (id, completed, reopenedAt, completedDate) =>
      updateRow(
        "tasks",
        id,
        {
          completed,
          reopened_at: reopenedAt ? new Date(reopenedAt).toISOString() : null,
          completed_date: completed ? completedDate || null : null,
        },
        rowToTask
      ),
    // Completes a task and, if it recurs, schedules its next occurrence, in
    // one transaction (the complete_task database function). Returns
    // { task, nextTask } as app task objects; nextTask is null when nothing
    // was scheduled, including when the task was already completed.
    complete: async (id, completedDate) => {
      const { data, error } = await supabase.rpc("complete_task", { p_task_id: id, p_completed_date: completedDate });
      if (error) throw error;
      return { task: rowToTask(data.task), nextTask: data.next_task ? rowToTask(data.next_task) : null };
    },
    remove: (id) => deleteRow("tasks", id),
  },
  expenses: {
    add: (e) => insertRow("expenses", expenseToRow(e), rowToExpense),
    update: (id, patch) => updateRow("expenses", id, expenseToRow(patch), rowToExpense),
    remove: (id) => deleteRow("expenses", id),
  },
  documents: {
    add: (d) => insertRow("documents", documentToRow(d), rowToDocument),
    update: (id, patch) => updateRow("documents", id, documentToRow(patch), rowToDocument),
    remove: (id) => deleteRow("documents", id),
  },
  furniture: {
    add: (f) => insertRow("furniture", furnitureToRow(f), rowToFurniture),
    update: (id, patch) => updateRow("furniture", id, furnitureToRow(patch), rowToFurniture),
    remove: (id) => deleteRow("furniture", id),
  },
};

export async function loadProfile(userId, fallbackName) {
  const { data, error } = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (data) return rowToProfile(data);

  const { data: created, error: insertError } = await supabase
    .from("profiles")
    .insert({ user_id: userId, name: fallbackName, address: "", plan: "free" })
    .select()
    .single();
  if (insertError) throw insertError;
  return rowToProfile(created);
}

export async function saveProfile(userId, profile) {
  const { data, error } = await supabase
    .from("profiles")
    .update(profileToRow(profile))
    .eq("user_id", userId)
    .select()
    .single();
  if (error) throw error;
  return rowToProfile(data);
}
