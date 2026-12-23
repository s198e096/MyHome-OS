import { createContext, useContext, useEffect, useMemo, useState } from "react";
import { FREE_SYSTEM_LIMIT, FILTER_OPTIONS, systemName, defaultExpectedLifeYears } from "./constants.js";
import { TODAY, CURRENT_YEAR, yearOf, daysUntil, computeForecast, nextDueAfterCompletion } from "./forecast.js";
import { isManualsLibUrl, MANUALSLIB_NAME } from "./manual-links.js";
import { syncTaskNotifications, clearTaskNotifications } from "./notifications.js";
import {
  db,
  loadAllData,
  loadAssistantEditableData,
  loadProfile,
  saveProfile as saveProfileRow,
  resolvePendingPropertyValue as resolvePendingPropertyValueRow,
  createCheckoutSession,
  createPortalSession,
  cancelSubscription,
  createReportCheckoutSession,
  loadReportPurchases,
  loadAiUsage,
  loadPlan,
  loadEnergyChecks,
  updateEnergyCheckStatus,
  removeStoredPhoto,
} from "./db.js";
import { useSession } from "./auth-context.js";

const AppDataContext = createContext(null);

// Serializes syncFilterReminder calls across the whole app (module-level,
// not per-provider-instance) so two near-simultaneous calls for the same
// system can't both read "no reminder yet" before either has written one.
let filterReminderQueue = Promise.resolve();

export function useAppData() {
  const value = useContext(AppDataContext);
  if (!value) throw new Error("useAppData must be used inside <AppDataProvider>");
  return value;
}

const NO_AI_USAGE = { chatTokensUsed: 0, chatResetsAt: null, fillUsed: 0 };

export function AppDataProvider({ children }) {
  const { session, signOut } = useSession();
  const [dataLoaded, setDataLoaded] = useState(false);
  const [systems, setSystems] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [warranties, setWarranties] = useState([]);
  const [systemProblems, setSystemProblems] = useState([]);
  const [furniture, setFurniture] = useState([]);
  const [energyChecks, setEnergyChecks] = useState([]);
  const [reportPurchases, setReportPurchases] = useState([]);
  const [aiUsage, setAiUsage] = useState(NO_AI_USAGE);
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    if (!session) {
      setReportPurchases([]);
      setAiUsage(NO_AI_USAGE);
      setDataLoaded(false);
      setSystems([]);
      setTasks([]);
      setExpenses([]);
      setDocuments([]);
      setWarranties([]);
      setSystemProblems([]);
      setFurniture([]);
      setEnergyChecks([]);
      setProfile(null);
      clearTaskNotifications().catch(() => {});
      return;
    }

    let cancelled = false;
    (async () => {
      try {
        const fallbackName = session.user.email?.split("@")[0] || "New user";
        // Set via `options.data` on supabase.auth.signUp — travels with the
        // user object regardless of email-confirmation status, unlike a
        // profiles-table write (which needs a session the user doesn't have yet).
        const meta = session.user.user_metadata || {};
        const signupMeta = { firstName: meta.first_name, lastName: meta.last_name, phone: meta.phone };
        const [all, profileRow, checksResult, purchasesResult, usageResult] = await Promise.all([
          loadAllData(),
          loadProfile(session.user.id, fallbackName, signupMeta),
          loadEnergyChecks().catch((err) => {
            console.error("Failed to load energy checks:", err);
            return [];
          }),
          // Tolerates the purchases table not existing yet, so the app still
          // loads before that migration has been run.
          loadReportPurchases().catch(() => []),
          // Same tolerance for the AI-usage table (migration 0031).
          loadAiUsage().catch(() => NO_AI_USAGE),
        ]);
        if (cancelled) return;
        setReportPurchases(purchasesResult);
        setAiUsage(usageResult);
        setSystems(all.systems);
        setTasks(all.tasks);
        setExpenses(all.expenses);
        setDocuments(all.documents);
        setWarranties(all.warranties);
        setSystemProblems(all.systemProblems);
        setFurniture(all.furniture);
        setEnergyChecks(checksResult);
        setProfile({ ...profileRow, email: session.user.email, memberSince: session.user.created_at });
        setDataLoaded(true);
      } catch (err) {
        if (cancelled) return;
        // The session's own validity is checked at sign-in time
        // (auth-context.js), but a user deleted mid-session (e.g. from
        // another device, or the dashboard) would only surface here, as
        // every query for their now-nonexistent row fails. Rather than
        // leaving the app stuck on a blank screen forever (dataLoaded never
        // becomes true), fall back to signed-out instead.
        console.error("Failed to load account data:", err);
        await signOut();
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [session, signOut]);

  // Keeps on-device reminders in sync with the open-tasks list, once data
  // has actually loaded (otherwise the initial empty array would wipe out
  // any reminders already scheduled from a previous session).
  useEffect(() => {
    if (!dataLoaded) return;
    syncTaskNotifications(tasks).catch((err) => console.error("Failed to sync task notifications:", err));
  }, [dataLoaded, tasks]);

  const systemById = (id) => systems.find((s) => s.id === id);

  const upcomingTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.completed)
        .slice()
        .sort((a, b) => {
          if (a.reopenedAt || b.reopenedAt) return (b.reopenedAt || 0) - (a.reopenedAt || 0);
          return daysUntil(a.dueDate) - daysUntil(b.dueDate);
        }),
    [tasks]
  );

  const spentThisYear = expenses
    .filter((e) => yearOf(e.date) === CURRENT_YEAR)
    .reduce((s, e) => s + e.amount, 0);

  const forecast = useMemo(() => computeForecast(systems, expenses), [systems, expenses]);

  const next12mo = forecast[0].amount * 0.4 + (forecast[1] ? forecast[1].amount * 0.6 : 0);
  const monthlyReserve = Math.round(forecast.reduce((s, f) => s + f.amount, 0) / (forecast.length * 12));

  // Plain-language breakdown behind the "Next 12 months" figure above: each
  // of the two years it blends, split into its everyday-spending base (this
  // year's actual total so far, or the typical-year average for next year)
  // versus any big system replacements due that year.
  function yearBreakdown(f) {
    if (!f) return null;
    const bigCost = f.systems.reduce((s, sys) => s + sys.replacementCost, 0);
    return {
      year: f.year,
      amount: f.amount,
      base: f.amount - bigCost,
      replacements: f.systems.map((sys) => ({ id: sys.id, name: systemName(sys), cost: sys.replacementCost })),
    };
  }
  const next12moBreakdown = { thisYear: yearBreakdown(forecast[0]), nextYear: yearBreakdown(forecast[1]) };

  // Same per-year breakdown, but for every year the monthly reserve spreads
  // across — so the explanation can show which of those years carry a big
  // system replacement, rather than just the one averaged-out number.
  const monthlyReserveBreakdown = {
    years: forecast.map(yearBreakdown),
    totalAmount: forecast.reduce((s, f) => s + f.amount, 0),
    months: forecast.length * 12,
  };

  async function updateEnergyCheck(id, status) {
    const updated = await updateEnergyCheckStatus(id, status);
    setEnergyChecks((cs) => cs.map((c) => (c.id === id ? updated : c)));
  }

  async function createQuickTask(title) {
    const dueDate = new Date(TODAY.getTime() + 14 * 86400000).toISOString().slice(0, 10);
    const created = await db.tasks.add({ title, dueDate, systemId: null, completed: false });
    setTasks((ts) => [...ts, created]);
  }

  function addSystemAtLimit() {
    const activeCount = systems.filter((s) => !s.archived).length;
    return profile.plan === "free" && activeCount >= FREE_SYSTEM_LIMIT;
  }

  async function toggleTask(id, completedDate) {
    const t = tasks.find((t) => t.id === id);
    if (t.completed) {
      // Reopening: a plain update. Removing a spawned next occurrence is
      // undoTaskCompletion's job.
      const updated = await db.tasks.setCompleted(id, false, Date.now());
      setTasks((ts) => ts.map((t) => (t.id === id ? updated : t)));
      return;
    }
    // Completing goes through the complete_task database function, which
    // also schedules a recurring task's next occurrence as a new row (so
    // this one still shows under Completed as something actually done), in
    // one transaction. The date is the user's local day, not the server's.
    const { task, nextTask } = await db.tasks.complete(id, completedDate || TODAY.toISOString().slice(0, 10));
    setTasks((ts) => [...ts.map((x) => (x.id === id ? task : x)), ...(nextTask ? [nextTask] : [])]);
  }

  // Completing a task from the "did this cost anything?" prompt: optionally
  // logs a linked expense first (so it's in the expense log with its own
  // parts/labor/time-or-vendor breakdown), then completes the task as
  // usual. `vendor` means different things depending on `diy` (where the
  // parts were bought vs. who was hired), and `timeSpentHours` is the owner's
  // own time for a DIY job but how long the work took for a hired one - it's
  // the same column either way since `diy` already disambiguates it.
  async function completeTaskWithCost(id, cost, completedDate) {
    const t = tasks.find((x) => x.id === id);
    const date = completedDate || TODAY.toISOString().slice(0, 10);
    if (cost) {
      const partsCost = cost.partsCost ? Number(cost.partsCost) : null;
      const laborCost = cost.laborCost ? Number(cost.laborCost) : null;
      const created = await db.expenses.add({
        systemId: t?.systemId || null,
        taskId: id,
        amount: (partsCost || 0) + (laborCost || 0),
        date,
        category: "Maintenance",
        note: t?.title || "Task",
        partsCost,
        laborCost,
        diy: cost.diy,
        timeSpentHours: cost.timeSpentHours ? Number(cost.timeSpentHours) : null,
        vendor: cost.vendor ? cost.vendor.trim() : null,
      });
      setExpenses((es) => [...es, created]);
      // A photo of the work/labor receipt, if one was taken — filed under
      // its own "Maintenance Invoices" document category rather than
      // "Receipt", since it's evidence of a job done, not a purchase.
      if (cost.receiptPhotoUrl) {
        await addDocument(t?.title ? `${t.title} Invoice` : "Maintenance Invoice", "Maintenance Invoice", t?.systemId || null, cost.receiptPhotoUrl, id, created.id);
      }
    }
    await toggleTask(id, date);
  }

  async function addTask(title, dueDate, systemId, recurrence, notes) {
    const created = await db.tasks.add({ title, dueDate, systemId, completed: false, recurrence: recurrence || null, notes: notes || null });
    setTasks((ts) => [...ts, created]);
    return created;
  }

  async function updateTask(id, patch) {
    const current = tasks.find((t) => t.id === id);
    const updated = await db.tasks.update(id, { ...current, ...patch });
    setTasks((ts) => ts.map((t) => (t.id === id ? updated : t)));
    return updated;
  }

  async function deleteTask(id) {
    await db.tasks.remove(id);
    setTasks((ts) => ts.filter((t) => t.id !== id));
  }

  // Removing a completed task from the Completed tab means "this didn't
  // happen" — it reopens the task (restoring its original, now-overdue due
  // date) rather than just deleting the log entry. For a recurring task,
  // completing it already spawned its next occurrence as a separate row
  // (see toggleTask), so that spawned row is deleted too — otherwise
  // reopening the original would leave both sitting in the open list at once.
  async function undoTaskCompletion(id) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    if (t.recurrence) {
      // Same inputs as when it was completed (the stored completion date), so
      // this finds exactly the row that completing it created.
      const nextDueDate = nextDueAfterCompletion(t.dueDate, t.recurrence, t.completedDate);
      const spawned = tasks.find(
        (x) => x.id !== id && !x.completed && x.title === t.title && x.systemId === t.systemId && x.recurrence === t.recurrence && x.dueDate === nextDueDate
      );
      if (spawned) await deleteTask(spawned.id);
    }
    // Reverts whatever completing it logged: the expense (parts/labor/time
    // or vendor cost) and any receipt photo filed as a Maintenance Invoice —
    // undoing the completion should leave no trace it happened.
    for (const e of expenses.filter((x) => x.taskId === id)) {
      await deleteExpense(e.id);
    }
    for (const d of documents.filter((x) => x.taskId === id)) {
      await deleteDocument(d.id);
    }
    await toggleTask(id);
  }

  // `timeSpentHours` is the owner's own time on the job, when they logged any;
  // that makes it a do-it-yourself job, the same as one completed from a task.
  async function addExpense(amount, category, note, systemId, date, timeSpentHours) {
    const created = await db.expenses.add({
      amount,
      category,
      note,
      systemId,
      date: date || TODAY.toISOString().slice(0, 10),
      timeSpentHours: timeSpentHours || null,
      diy: timeSpentHours ? true : null,
    });
    setExpenses((es) => [...es, created]);
    return created;
  }

  async function updateExpense(id, patch) {
    const current = expenses.find((e) => e.id === id);
    const updated = await db.expenses.update(id, { ...current, ...patch });
    setExpenses((es) => es.map((e) => (e.id === id ? updated : e)));
    return updated;
  }

  async function deleteExpense(id) {
    await db.expenses.remove(id);
    setExpenses((es) => es.filter((e) => e.id !== id));
    // Its receipt stays in Documents; the database unlinks it (on delete set
    // null), so mirror that locally.
    setDocuments((ds) => ds.map((d) => (d.expenseId === id ? { ...d, expenseId: null } : d)));
  }

  // `expenseId`: the expense this is the receipt for, so the expense shows it.
  async function addDocument(label, type, systemId, photoUrl, taskId, expenseId) {
    const created = await db.documents.add({ label, type, systemId, photoUrl: photoUrl || null, taskId: taskId || null, expenseId: expenseId || null });
    setDocuments((ds) => [...ds, created]);
    return created;
  }

  async function updateDocument(id, patch) {
    const current = documents.find((d) => d.id === id);
    const updated = await db.documents.update(id, { ...current, ...patch });
    setDocuments((ds) => ds.map((d) => (d.id === id ? updated : d)));
    return updated;
  }

  async function deleteDocument(id) {
    const doc = documents.find((d) => d.id === id);
    await db.documents.remove(id);
    setDocuments((ds) => ds.filter((d) => d.id !== id));
    // A manual PDF or an uploaded photo saved to the user's storage goes
    // with its document.
    await removeStoredPhoto(doc?.photoUrl);
  }

  async function addWarranty(systemId, type, expirationDate, estimated) {
    const created = await db.warranties.add({ systemId, type, expirationDate, estimated });
    setWarranties((ws) => [...ws, created]);
    return created;
  }

  async function updateWarranty(id, patch) {
    const current = warranties.find((w) => w.id === id);
    const updated = await db.warranties.update(id, { ...current, ...patch });
    setWarranties((ws) => ws.map((w) => (w.id === id ? updated : w)));
    return updated;
  }

  async function deleteWarranty(id) {
    await db.warranties.remove(id);
    setWarranties((ws) => ws.filter((w) => w.id !== id));
  }

  async function addSystemProblem(systemId, description) {
    const created = await db.systemProblems.add({ systemId, description });
    setSystemProblems((ps) => [...ps, created]);
    return created;
  }

  async function addFurniture(item) {
    const created = await db.furniture.add(item);
    setFurniture((fs) => [...fs, created]);
    return created;
  }

  async function updateFurniture(id, patch) {
    const current = furniture.find((f) => f.id === id);
    const updated = await db.furniture.update(id, { ...current, ...patch });
    setFurniture((fs) => fs.map((f) => (f.id === id ? updated : f)));
    return updated;
  }

  async function deleteFurniture(id) {
    await db.furniture.remove(id);
    setFurniture((fs) => fs.filter((f) => f.id !== id));
  }

  async function syncFilterReminder(sys) {
    if (sys.category !== "hvac_indoor" || !sys.filterSize) return;
    const days = FILTER_OPTIONS.find((f) => f.key === sys.filterSize)?.days;
    if (!days) return;
    const dueDate = new Date(TODAY.getTime() + days * 86400000).toISOString().slice(0, 10);

    async function run() {
      const existing = await db.tasks.findIncompleteByTitle(sys.id, "Replace HVAC air filter");
      if (existing) {
        if (existing.dueDate === dueDate) return;
        const updated = await db.tasks.update(existing.id, { ...existing, dueDate });
        setTasks((ts) => (ts.some((t) => t.id === updated.id) ? ts.map((t) => (t.id === updated.id ? updated : t)) : [...ts, updated]));
      } else {
        const created = await db.tasks.add({ title: "Replace HVAC air filter", dueDate, systemId: sys.id, completed: false });
        setTasks((ts) => [...ts, created]);
      }
    }

    // Checked straight against the database (not the local `tasks` cache,
    // which could be stale) and serialized via a shared queue, so two
    // near-simultaneous calls for the same system (e.g. a fast double-tap on
    // Save) can't both read "no reminder yet" and both insert one. The
    // queue is neutralized on each link so one failed sync doesn't
    // permanently break it for unrelated later calls.
    const turn = filterReminderQueue.catch(() => {}).then(run);
    filterReminderQueue = turn.catch(() => {});
    await turn;
  }

  async function addSystem(sys) {
    const payload = {
      ...sys,
      expectedLifeYears: sys.expectedLifeYears ?? defaultExpectedLifeYears(sys.category, sys.brand),
    };
    const created = await db.systems.add(payload);
    setSystems((ss) => [...ss, created]);
    await syncFilterReminder(created);
    return created;
  }

  async function updateSystem(id, patch) {
    const current = systems.find((s) => s.id === id);
    const updated = await db.systems.update(id, { ...current, ...patch });
    setSystems((ss) => ss.map((s) => (s.id === id ? updated : s)));
    await syncFilterReminder(updated);
    return updated;
  }

  // Marks a system archived instead of deleting it when it's upgraded — its
  // documents, past tasks, and expenses stay intact for history, it just
  // drops out of active lists and pickers.
  async function archiveSystem(id) {
    return updateSystem(id, { archived: true });
  }

  async function attachManualDocument(systemId, brand, model, manualUrl) {
    const category = systems.find((s) => s.id === systemId)?.category;
    // A ManualsLib link is labeled with its source so it's clear it opens off-app.
    const suffix = isManualsLibUrl(manualUrl) ? ` (${MANUALSLIB_NAME})` : "";
    const created = await db.documents.add({ label: `${systemName({ brand, model, category })} Manual${suffix}`, type: "Manual", systemId, photoUrl: manualUrl });
    setDocuments((ds) => [...ds, created]);
  }

  // Deleting a system keeps its documents unless `deleteDocuments` is set: by
  // default they're detached and show up under "General" in Docs. With
  // `deleteDocuments` the manuals, receipts, warranty papers and so on go with
  // it, along with any uploaded files. The system is removed first, so if that
  // fails nothing has been touched; if a document then fails to delete it is
  // simply left under General. Returns how many documents couldn't be deleted.
  //
  // Its tasks work the same way: by default they're detached and stay under
  // "General" in Tasks and on the calendar; with `deleteTasks` its open
  // (not yet completed) tasks are deleted too. Completed tasks are history, so
  // they stay either way. `failedTasks` is how many couldn't be deleted (they
  // are left under General).
  async function deleteSystem(id, { deleteDocuments = false, deleteTasks = false } = {}) {
    const linkedDocuments = deleteDocuments ? documents.filter((d) => d.systemId === id) : [];
    const linkedTasks = deleteTasks ? tasks.filter((t) => t.systemId === id && !t.completed) : [];
    await db.systems.remove(id);
    setSystems((ss) => ss.filter((s) => s.id !== id));
    // The database nulls system_id on linked rows (on delete set null); mirror that locally.
    const unlink = (row) => (row.systemId === id ? { ...row, systemId: null } : row);
    setTasks((ts) => ts.map(unlink));
    setExpenses((es) => es.map(unlink));
    setDocuments((ds) => ds.map(unlink));
    // Warranties require a system (no "general" warranty), so the database
    // cascade-deletes them — mirror that locally instead of unlinking.
    setWarranties((ws) => ws.filter((w) => w.systemId !== id));

    let failedDocuments = 0;
    for (const doc of linkedDocuments) {
      try {
        await db.documents.remove(doc.id);
        setDocuments((ds) => ds.filter((d) => d.id !== doc.id));
        await removeStoredPhoto(doc.photoUrl);
      } catch {
        failedDocuments += 1;
      }
    }

    let failedTasks = 0;
    for (const task of linkedTasks) {
      try {
        await db.tasks.remove(task.id);
        setTasks((ts) => ts.filter((t) => t.id !== task.id));
      } catch {
        failedTasks += 1;
      }
    }
    return { failedDocuments, failedTasks };
  }

  async function saveProfile(next) {
    const updated = await saveProfileRow(session.user.id, { ...profile, ...next });
    // email/memberSince always come from the session, never the profiles
    // row (see the initial load above) — re-applied here too in case
    // anything upstream ever reintroduces those keys in `updated`.
    setProfile((p) => ({ ...p, ...updated, email: session.user.email, memberSince: session.user.created_at }));
  }

  async function resolvePropertyValuePrompt(accept) {
    const updated = await resolvePendingPropertyValueRow(session.user.id, accept, profile.propertyValuePending);
    setProfile((p) => ({ ...p, ...updated }));
  }

  // Only ever called with a paid plan id — switching to Free goes through
  // cancelPlan instead, which the caller gates behind its own confirmation.
  async function selectPlan(planId) {
    return createCheckoutSession(planId);
  }

  async function manageBilling() {
    return createPortalSession();
  }

  // Switches a paid account to Free — see cancelSubscription for exactly
  // when `plan` itself changes. The caller shows its own confirmation
  // before calling this, since it's a billing-affecting action.
  async function cancelPlan() {
    return cancelSubscription();
  }

  // Plans change in Stripe's browser page, not in the app, and the webhook
  // updates the profile a moment later - so re-read it once the browser closes
  // (and whenever a limit message says "upgrade") instead of waiting for the
  // next app launch to notice the new plan.
  async function refreshPlan() {
    const plan = await loadPlan(session.user.id);
    if (plan) setProfile((p) => ({ ...p, plan }));
    return plan;
  }

  // Free-plan AI allowance used so far (see loadAiUsage). Called after each AI
  // question / auto-fill so the "N left" counters stay current.
  async function refreshAiUsage() {
    const usage = await loadAiUsage();
    setAiUsage(usage);
    return usage;
  }

  // The current (unexpired) purchase of a paid report, or null. A purchase
  // keeps working until the expiry the server stamped on it.
  function activeReportPurchase(type) {
    const now = Date.now();
    return reportPurchases.find((p) => p.reportType === type && new Date(p.expiresAt).getTime() > now) || null;
  }

  async function buyReport(type) {
    return createReportCheckoutSession(type);
  }

  async function refreshReportPurchases() {
    const list = await loadReportPurchases();
    setReportPurchases(list);
    return list;
  }

  // See loadAssistantEditableData's own comment for why this exists.
  async function refreshAssistantEditableData() {
    const next = await loadAssistantEditableData();
    setSystems(next.systems);
    setTasks(next.tasks);
    setExpenses(next.expenses);
    setDocuments(next.documents);
  }

  const value = {
    dataLoaded,
    systems,
    tasks,
    expenses,
    documents,
    warranties,
    systemProblems,
    furniture,
    energyChecks,
    profile,
    systemById,
    upcomingTasks,
    spentThisYear,
    forecast,
    next12mo,
    next12moBreakdown,
    monthlyReserve,
    monthlyReserveBreakdown,
    addSystemAtLimit,
    isFreePlan: profile?.plan === "free",
    aiUsage,
    refreshAiUsage,
    refreshPlan,
    updateEnergyCheck,
    createQuickTask,
    toggleTask,
    completeTaskWithCost,
    addTask,
    updateTask,
    deleteTask,
    undoTaskCompletion,
    addExpense,
    updateExpense,
    deleteExpense,
    addDocument,
    updateDocument,
    deleteDocument,
    addWarranty,
    updateWarranty,
    deleteWarranty,
    addSystemProblem,
    addFurniture,
    updateFurniture,
    deleteFurniture,
    addSystem,
    updateSystem,
    archiveSystem,
    attachManualDocument,
    deleteSystem,
    saveProfile,
    resolvePropertyValuePrompt,
    selectPlan,
    manageBilling,
    cancelPlan,
    reportPurchases,
    activeReportPurchase,
    buyReport,
    refreshReportPurchases,
    refreshAssistantEditableData,
  };

  return <AppDataContext.Provider value={value}>{children}</AppDataContext.Provider>;
}
