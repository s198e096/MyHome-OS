import * as Linking from "expo-linking";
import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import { supabase } from "./supabase.js";
import { storedPhotoPath } from "./manual-links.js";
import { FREE_AI_CHAT_TOKEN_LIMIT } from "./constants.js";

const rowToSystem = (r) => ({
  id: r.id,
  brand: r.brand,
  model: r.model,
  serialNumber: r.serial_number || "",
  category: r.category,
  systemType: r.system_type || "",
  location: r.location,
  purchaseDate: r.purchase_date || "",
  purchasePrice: r.purchase_price,
  expectedLifeYears: r.expected_life_years,
  replacementCost: r.replacement_cost,
  warrantyExpiration: r.warranty_expiration || "",
  photoUrl: r.photo_url,
  filterSize: r.filter_size || "",
  gutterType: r.gutter_type || "",
  downspoutType: r.downspout_type || "",
  condition: r.condition || "",
  size: r.size || "",
  warrantyRegistered: r.warranty_registered ?? false,
  archived: r.archived ?? false,
});

// `condition` and `size` (migration 0039) are only sent when there is
// something to write - a value, or null to clear one that was set - and left
// out otherwise (an undefined key is dropped when the request is sent), so
// saving a system that doesn't use them keeps working on a database the
// migration hasn't been run on yet.
const optionalColumn = (v) => (v === null ? null : v || undefined);

const systemToRow = (s) => ({
  brand: s.brand,
  model: s.model,
  serial_number: s.serialNumber || null,
  category: s.category,
  system_type: s.systemType || null,
  location: s.location,
  purchase_date: s.purchaseDate || null,
  purchase_price: s.purchasePrice,
  expected_life_years: s.expectedLifeYears,
  replacement_cost: s.replacementCost,
  warranty_expiration: s.warrantyExpiration || null,
  photo_url: s.photoUrl || null,
  filter_size: s.filterSize || null,
  gutter_type: s.gutterType || null,
  downspout_type: s.downspoutType || null,
  condition: optionalColumn(s.condition),
  size: optionalColumn(s.size),
  warranty_registered: !!s.warrantyRegistered,
  archived: !!s.archived,
});

const rowToTask = (r) => ({
  id: r.id,
  systemId: r.system_id,
  title: r.title,
  dueDate: r.due_date || "",
  completed: r.completed,
  duration: r.duration,
  difficulty: r.difficulty,
  reopenedAt: r.reopened_at ? new Date(r.reopened_at).getTime() : null,
  recurrence: r.recurrence || "",
  completedDate: r.completed_date || "",
  notes: r.notes || "",
});

const taskToRow = (t) => ({
  system_id: t.systemId || null,
  title: t.title,
  due_date: t.dueDate || null,
  completed: t.completed,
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
  // The expense this is the receipt for, if any (migration 0038).
  expenseId: r.expense_id || null,
  type: r.type,
  label: r.label,
  photoUrl: r.photo_url,
});

const documentToRow = (d) => ({
  system_id: d.systemId || null,
  task_id: d.taskId || null,
  expense_id: d.expenseId || null,
  type: d.type,
  label: d.label,
  photo_url: d.photoUrl || null,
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
  // No `email` key here at all — it comes from the auth session, not this
  // table. An explicit `email: undefined` would still overwrite a real
  // email when this gets spread into existing profile state (`{...a,
  // ...b}` applies an explicit undefined, unlike a merely-absent key).
  firstName: r.first_name,
  lastName: r.last_name,
  phone: r.phone,
  address: r.address,
  propertyName: r.property_name || "",
  propertyValue: r.property_value,
  propertyValueSource: r.property_value_source,
  propertyValueUpdatedAt: r.property_value_updated_at,
  propertyValuePending: r.property_value_pending,
  propertyValuePendingFetchedAt: r.property_value_pending_fetched_at,
  bedrooms: r.bedrooms,
  yearBuilt: r.year_built,
  purchasePrice: r.purchase_price,
  bathrooms: r.bathrooms,
  squareFootage: r.square_footage,
  lotSize: r.lot_size,
  propertyType: r.property_type,
  roomCount: r.room_count,
  floorCount: r.floor_count,
  roofType: r.roof_type,
  heatingType: r.heating_type,
  coolingType: r.cooling_type,
  foundationType: r.foundation_type,
  exteriorType: r.exterior_type,
  architectureType: r.architecture_type,
  hasGarage: r.has_garage,
  garageType: r.garage_type,
  garageSpaces: r.garage_spaces,
  hasPool: r.has_pool,
  poolType: r.pool_type,
  hasFireplace: r.has_fireplace,
  fireplaceType: r.fireplace_type,
  hoaFee: r.hoa_fee,
  plan: r.plan,
  onboardingCompleted: r.onboarding_completed,
  tutorialCompleted: r.tutorial_completed,
  avatarType: r.avatar_type,
  avatarPhotoUrl: r.avatar_photo_url,
});

const profileToRow = (p) => ({
  name: p.name,
  first_name: p.firstName ?? null,
  last_name: p.lastName ?? null,
  phone: p.phone ?? null,
  address: p.address,
  avatar_type: p.avatarType || null,
  avatar_photo_url: p.avatarPhotoUrl || null,
  property_name: p.propertyName || null,
  property_value: p.propertyValue ?? null,
  property_value_source: p.propertyValueSource || null,
  bedrooms: p.bedrooms ?? null,
  year_built: p.yearBuilt ?? null,
  purchase_price: p.purchasePrice ?? null,
  bathrooms: p.bathrooms ?? null,
  square_footage: p.squareFootage ?? null,
  lot_size: p.lotSize ?? null,
  property_type: p.propertyType ?? null,
  room_count: p.roomCount ?? null,
  floor_count: p.floorCount ?? null,
  roof_type: p.roofType ?? null,
  heating_type: p.heatingType ?? null,
  cooling_type: p.coolingType ?? null,
  foundation_type: p.foundationType ?? null,
  exterior_type: p.exteriorType ?? null,
  architecture_type: p.architectureType ?? null,
  has_garage: p.hasGarage ?? null,
  garage_type: p.garageType ?? null,
  garage_spaces: p.garageSpaces ?? null,
  has_pool: p.hasPool ?? null,
  pool_type: p.poolType ?? null,
  has_fireplace: p.hasFireplace ?? null,
  fireplace_type: p.fireplaceType ?? null,
  hoa_fee: p.hoaFee ?? null,
  // No plan here on purpose: only the Stripe webhook changes it (the database
  // ignores anything else), so sending the app's possibly stale copy is moot.
  onboarding_completed: p.onboardingCompleted,
  tutorial_completed: p.tutorialCompleted,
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

function generateId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

// Accepts an ImagePicker asset ({ uri, mimeType, fileName }) rather than a
// browser File, since that's what expo-image-picker / the camera return.
export async function uploadPhoto(asset) {
  const {
    data: { user },
  } = await supabase.auth.getUser();

  // Normalize to JPEG regardless of source format — iPhone cameras capture
  // HEIC by default, which Claude's vision API (used by the AI label-scan
  // feature) rejects outright. Also downscale to a max width and compress —
  // full-resolution camera photos can exceed Claude's 10MB image limit.
  const context = ImageManipulator.manipulate(asset.uri);
  context.resize({ width: 1600 });
  const rendered = await context.renderAsync();
  const { uri: jpegUri } = await rendered.saveAsync({ format: SaveFormat.JPEG, compress: 0.8 });

  const path = `${user.id}/${generateId()}.jpg`;

  // Upload the raw bytes as an ArrayBuffer rather than a Blob — React
  // Native's fetch().blob() polyfill doesn't carry the content-type through
  // to Supabase Storage's upload, which then serves the file back as
  // text/plain regardless of the `contentType` option passed here.
  const response = await fetch(jpegUri);
  const arrayBuffer = await response.arrayBuffer();

  const { error } = await supabase.storage.from("photos").upload(path, arrayBuffer, {
    cacheControl: "3600",
    contentType: "image/jpeg",
  });
  if (error) throw error;

  return supabase.storage.from("photos").getPublicUrl(path).data.publicUrl;
}

// Removes a file (a scanned manual PDF, or a photo uploaded through
// PhotoPicker) from our own storage when its document is deleted, so it
// doesn't pile up unreferenced. Any other URL (a ManualsLib link) has no
// such file and is left alone. Best-effort and never throws: the document
// is already gone either way, and a leftover file is harmless.
export async function removeStoredPhoto(url) {
  const path = storedPhotoPath(url);
  if (!path) return;
  try {
    await supabase.storage.from("photos").remove([path]);
  } catch {
    // ignore
  }
}

// Called before supabase.auth.signUp(), so a duplicate email or phone gets a
// clear message instead of signUp()'s deliberately silent "check your email"
// (and instead of firing off a confirmation email for an email that's
// already registered).
export async function checkSignupAvailability(email, phone) {
  const { data, error } = await supabase.functions.invoke("check-signup-availability", {
    body: { email: email || null, phone: phone || null },
  });
  if (error) throw error;
  return data;
}

// Called before supabase.auth.updateUser() on the password-reset screen, so
// re-submitting the account's current password gets a clear "can't reuse
// your old password" message instead of silently succeeding.
export async function checkPasswordReuse(password) {
  const { data, error } = await supabase.functions.invoke("check-password-reuse", {
    body: { password },
  });
  if (error) throw error;
  return data;
}

// Reads one label photo (a URL) or several (an array) as a single scan, since
// the model and serial numbers are often on different parts of the unit. The
// first photo is also sent as `photoUrl`, so a deployment of the function that
// only reads one photo still reads that one rather than rejecting the request.
export async function scanSystemLabel(photos) {
  const photoUrls = (Array.isArray(photos) ? photos : [photos]).filter(Boolean);
  const { data, error } = await supabase.functions.invoke("scan-system-label", {
    body: { photoUrl: photoUrls[0], photoUrls },
  });
  if (error) throw error;
  return data;
}

// Extracts purchase date and every distinct warranty coverage (e.g. Parts
// vs. Labor) from a receipt and/or warranty certificate — each can be
// multiple page photos, passed as arrays. Returns
// { purchaseDate, warranties: [{ type, expirationDate, estimated }] } — an
// empty `warranties` array means nothing was found (and no web-search
// fallback was possible). `brand`/`model`/`category`/`purchaseDate` are
// optional context that lets the function (a) fall back to a web-searched
// warranty estimate when no document states one, and (b) compute an
// expiration date from a stated duration even when the purchase date comes
// from somewhere other than this receipt (e.g. already typed in by the
// user).
export async function scanWarrantyDocs({ receiptPhotoUrls, warrantyPhotoUrls, brand, model, category, purchaseDate }) {
  const { data, error } = await supabase.functions.invoke("scan-warranty-docs", {
    body: { receiptPhotoUrls, warrantyPhotoUrls, brand, model, category, purchaseDate },
  });
  if (error) throw error;
  return data;
}

export async function fetchPropertyDetails(address) {
  const { data, error } = await supabase.functions.invoke("property-lookup", {
    body: { address },
  });
  if (error) throw error;
  return data;
}

// supabase-js reports every non-2xx reply from an edge function as one generic
// error and keeps the real reply in `error.context`. Pull the status and the
// function's own message out so the screen can say what actually went wrong.
async function describeFunctionError(error) {
  let detail = "";
  let body = null;
  try {
    body = await error.context.json();
    detail = body?.error || body?.message || JSON.stringify(body);
  } catch {
    // No readable reply body (e.g. the request never reached the function).
  }
  const err = new Error(detail || error?.message || "Request failed");
  err.status = error?.context?.status ?? null;
  err.detail = detail;
  err.network = error?.name === "FunctionsFetchError";
  // Set by the AI functions when a Free-plan allowance is used up (as opposed
  // to any other failure): the kind ("chat" or "fill") and when it frees up.
  err.limitReached = body?.code === "limit_reached";
  err.limitKind = body?.kind ?? null;
  err.resetsAt = body?.resetsAt ?? null;
  return err;
}

// The signed-in user's current plan straight from the database - the Stripe
// webhook changes it after checkout, so the copy the app loaded can be stale.
export async function loadPlan(userId) {
  const { data, error } = await supabase.from("profiles").select("plan").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  return data?.plan ?? null;
}

// How much of the Free plan's AI allowance the signed-in user has used:
// Ask Anything tokens over the last 24 hours (and when enough of them age out
// to be under the limit again), and AI auto-fills used in total. Read-only -
// the edge functions write these rows. Same rules as claim_ai_use (migration
// 0039), which is what actually enforces the limit.
export async function loadAiUsage() {
  const { data, error } = await supabase.from("ai_usage").select("kind, used_at, total_tokens").order("used_at", { ascending: true });
  if (error) throw error;
  const DAY = 24 * 60 * 60 * 1000;
  const chat = data.filter((r) => r.kind === "chat" && new Date(r.used_at).getTime() > Date.now() - DAY);
  const chatTokensUsed = chat.reduce((sum, r) => sum + (r.total_tokens || 0), 0);
  // Oldest first: once the oldest requests age out, is what's left under the limit?
  let chatResetsAt = null;
  if (chatTokensUsed >= FREE_AI_CHAT_TOKEN_LIMIT) {
    let remaining = chatTokensUsed;
    for (const r of chat) {
      remaining -= r.total_tokens || 0;
      if (remaining < FREE_AI_CHAT_TOKEN_LIMIT) {
        chatResetsAt = new Date(new Date(r.used_at).getTime() + DAY).toISOString();
        break;
      }
    }
  }
  return {
    chatTokensUsed,
    chatResetsAt,
    fillUsed: data.filter((r) => r.kind === "fill").length,
  };
}

// `actionsPerformed` lists which tools (if any) the assistant actually used
// this turn (e.g. ["add_system"]) — the caller refreshes systems/tasks from
// the server when it's non-empty, since those tools write to the database
// directly here, bypassing the usual add/update functions that keep local
// state in sync.
//
// `utcOffsetMinutes` tells the function which calendar day it is for this user
// (it runs in UTC), so "today"/"yesterday" in the assistant's answers match
// the user's own.
export async function askAssistant(messages) {
  const { data, error } = await supabase.functions.invoke("ask-assistant", {
    body: { messages, utcOffsetMinutes: new Date().getTimezoneOffset() },
  });
  if (error) throw await describeFunctionError(error);
  return { reply: data.reply, actionsPerformed: data.actionsPerformed || [] };
}

// The origin sent with each Stripe request is the app screen to come back to
// when Stripe finishes: supabase/functions/checkout-redirect redirects the
// browser there (adding `checkout=success|cancel`), so a plan checkout and the
// billing portal land on the plan screen and a report purchase on the Account
// tab, rather than on whatever screen the app opens by default.
export async function createCheckoutSession(planId) {
  const origin = Linking.createURL("/account/plan");
  const { data, error } = await supabase.functions.invoke("create-checkout-session", {
    body: { planId, origin },
  });
  if (error) throw await describeFunctionError(error);
  return data.url;
}

// One-time purchase of a paid PDF report ("home_sale" or "insurance_inventory").
// Returns the Stripe Checkout URL; the purchase is recorded by the Stripe
// webhook once payment completes, not by the app.
export async function createReportCheckoutSession(reportType) {
  const origin = Linking.createURL("/account");
  const { data, error } = await supabase.functions.invoke("create-checkout-session", {
    body: { reportType, origin },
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

// Permanently deletes the signed-in user's account and everything in it. The
// delete-account function does the real work (cancels any Stripe subscription,
// removes the uploaded files, deletes the user and, by cascade, all their
// rows); it re-checks the typed confirmation itself. Afterwards the session on
// this phone is dead weight, so it is dropped locally (a normal sign-out would
// ask the server to revoke a user that no longer exists).
export async function deleteAccount() {
  const { error } = await supabase.functions.invoke("delete-account", {
    body: { confirm: "delete" },
  });
  if (error) throw await describeFunctionError(error);
  await supabase.auth.signOut({ scope: "local" });
}

export async function createPortalSession() {
  const origin = Linking.createURL("/account/plan");
  const { data, error } = await supabase.functions.invoke("create-portal-session", {
    body: { origin },
  });
  if (error) throw await describeFunctionError(error);
  return data.url;
}

// Switches a paid account to Free. A recurring subscription is scheduled to
// cancel at the end of the current billing period (`immediate: false`, with
// `cancelAt` the Unix timestamp it takes effect) — `profiles.plan` itself
// doesn't change until then, via the Stripe webhook. A one-time Lifetime
// purchase has nothing to cancel, so it switches over right away
// (`immediate: true`).
export async function cancelSubscription() {
  const { data, error } = await supabase.functions.invoke("cancel-subscription", {});
  if (error) throw await describeFunctionError(error);
  return data;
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

// Re-fetches the tables the AI assistant can change — used after it adds,
// edits or deletes a system, task, expense or document directly in the
// database (see askAssistant's actionsPerformed), which bypasses
// addSystem/updateExpense/etc. and so never updates local state on its own
// the way those do.
export async function loadAssistantEditableData() {
  const [systems, tasks, expenses, documents] = await Promise.all([
    loadTable("systems", rowToSystem),
    loadTable("tasks", rowToTask),
    loadTable("expenses", rowToExpense),
    loadTable("documents", rowToDocument),
  ]);
  return { systems, tasks, expenses, documents };
}

export async function loadAllData() {
  const [systems, tasks, expenses, documents, furniture, warranties, systemProblems] = await Promise.all([
    loadTable("systems", rowToSystem),
    loadTable("tasks", rowToTask),
    loadTable("expenses", rowToExpense),
    loadTable("documents", rowToDocument),
    loadTable("furniture", rowToFurniture),
    loadTable("warranties", rowToWarranty).catch(() => []),
    loadTable("system_problems", rowToSystemProblem),
  ]);
  return { systems, tasks, expenses, documents, furniture, warranties, systemProblems };
}

export const db = {
  systems: {
    add: (s) => insertRow("systems", systemToRow(s), rowToSystem),
    update: (id, patch) => updateRow("systems", id, systemToRow(patch), rowToSystem),
    remove: (id) => deleteRow("systems", id),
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
    // one transaction (the complete_task database function, migration 0037).
    // Returns { task, nextTask } as app task objects; nextTask is null when
    // nothing was scheduled, including when the task was already completed.
    complete: async (id, completedDate) => {
      const { data, error } = await supabase.rpc("complete_task", { p_task_id: id, p_completed_date: completedDate });
      if (error) throw error;
      return { task: rowToTask(data.task), nextTask: data.next_task ? rowToTask(data.next_task) : null };
    },
    remove: (id) => deleteRow("tasks", id),
    // Reads straight from the database rather than the client cache, since
    // this backs a duplicate-prevention check that two near-simultaneous
    // saves could otherwise both pass against a stale local task list.
    findIncompleteByTitle: async (systemId, title) => {
      const { data, error } = await supabase
        .from("tasks")
        .select("*")
        .eq("system_id", systemId)
        .eq("title", title)
        .eq("completed", false)
        .order("created_at", { ascending: true })
        .limit(1);
      if (error) throw error;
      return data && data.length > 0 ? rowToTask(data[0]) : null;
    },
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
  warranties: {
    add: (w) => insertRow("warranties", warrantyToRow(w), rowToWarranty),
    update: (id, patch) => updateRow("warranties", id, warrantyToRow(patch), rowToWarranty),
    remove: (id) => deleteRow("warranties", id),
  },
  systemProblems: {
    add: (p) => insertRow("system_problems", systemProblemToRow(p), rowToSystemProblem),
  },
  // Saved via the submit-support-message edge function rather than a plain
  // insert, since it also best-effort files a GitHub issue (needs the
  // GITHUB_TOKEN secret, which only an edge function can hold).
  supportMessages: {
    add: async ({ type, category, message, photoUrls = [], appVersion, platform }) => {
      const { error } = await supabase.functions.invoke("submit-support-message", {
        body: { type, category, message, photoUrls, appVersion, platform },
      });
      if (error) throw await describeFunctionError(error);
    },
  },
  furniture: {
    add: (f) => insertRow("furniture", furnitureToRow(f), rowToFurniture),
    update: (id, patch) => updateRow("furniture", id, furnitureToRow(patch), rowToFurniture),
    remove: (id) => deleteRow("furniture", id),
  },
};

// `signupMeta` (first/last name, phone) comes from the auth session's
// user_metadata, set at sign-up time. Normally only used for the first-ever
// insert below, since every later load finds the row already there — but if
// an earlier load raced ahead with a session that hadn't hydrated its
// user_metadata yet (observed in practice: the row ends up inserted with
// first_name/last_name/phone all null even though auth.users has them), this
// backfills those fields from signupMeta instead of leaving them stuck empty
// forever.
export async function loadProfile(userId, fallbackName, signupMeta) {
  const { data, error } = await supabase.from("profiles").select("*").eq("user_id", userId).maybeSingle();
  if (error) throw error;
  if (data) {
    const patch = {};
    if (!data.first_name && signupMeta?.firstName) patch.first_name = signupMeta.firstName;
    if (!data.last_name && signupMeta?.lastName) patch.last_name = signupMeta.lastName;
    if (!data.phone && signupMeta?.phone) patch.phone = signupMeta.phone;
    if (!Object.keys(patch).length) return rowToProfile(data);

    // Only rewrites `name` too if it still looks like the untouched
    // email-derived fallback, so a name the user already edited by hand is
    // never silently overwritten by this backfill.
    if ((patch.first_name || patch.last_name) && data.name === fallbackName) {
      patch.name = `${patch.first_name || data.first_name || ""} ${patch.last_name || data.last_name || ""}`.trim();
    }
    const { data: patched, error: patchError } = await supabase
      .from("profiles")
      .update(patch)
      .eq("user_id", userId)
      .select()
      .single();
    if (patchError) throw patchError;
    return rowToProfile(patched);
  }

  const firstName = signupMeta?.firstName || "";
  const lastName = signupMeta?.lastName || "";
  const name = firstName ? `${firstName} ${lastName}`.trim() : fallbackName;
  const { data: created, error: insertError } = await supabase
    .from("profiles")
    .insert({
      user_id: userId,
      name,
      first_name: firstName || null,
      last_name: lastName || null,
      phone: signupMeta?.phone || null,
      address: "",
      plan: "free",
    })
    .select()
    .single();
  if (insertError) throw insertError;
  return rowToProfile(created);
}

export async function saveProfile(userId, profile) {
  // Upsert rather than a plain update: an update throws when zero rows
  // match (e.g. a profile row that's somehow missing, like a user whose
  // first-load insert in loadProfile never landed), crashing the Edit
  // Profile screen on save instead of just creating the row.
  const { data, error } = await supabase
    .from("profiles")
    .upsert({ user_id: userId, ...profileToRow(profile) }, { onConflict: "user_id" })
    .select()
    .single();
  if (error) throw error;
  return rowToProfile(data);
}

// Answers the "RentCast refreshed your home value" prompt: accept switches
// to the new estimate, decline just clears the pending suggestion and keeps
// the user's manually-entered value.
export async function resolvePendingPropertyValue(userId, accept, pendingValue) {
  const patch = accept
    ? {
        property_value: pendingValue,
        property_value_source: "RentCast",
        property_value_updated_at: new Date().toISOString(),
        property_value_pending: null,
        property_value_pending_fetched_at: null,
      }
    : { property_value_pending: null, property_value_pending_fetched_at: null };
  const { data, error } = await supabase.from("profiles").update(patch).eq("user_id", userId).select().single();
  if (error) throw error;
  return rowToProfile(data);
}
