import { useState, useMemo, useEffect } from "react";
import { TAB_ORDER, FREE_SYSTEM_LIMIT, FILTER_OPTIONS, systemName } from "../lib/constants.js";
import { TODAY, CURRENT_YEAR, daysUntil, yearOf, computeForecast, nextDueAfterCompletion } from "../lib/forecast.js";
import { supabase } from "../lib/supabase.js";
import { FILTER_TASK_TITLE } from "../lib/filterReminder.js";
import { problemMessage } from "../lib/problem-chat.js";
import { db, loadAllData, loadProfile, saveProfile as saveProfileRow, createCheckoutSession, createPortalSession, loadEnergyChecks, updateEnergyCheckStatus, deleteAccount, submitSupportMessage } from "../lib/db.js";
import AuthScreen from "../screens/AuthScreen.jsx";
import ResetPasswordScreen from "../screens/ResetPasswordScreen.jsx";
import TabBar from "../components/TabBar.jsx";
import WebNavRail from "../components/WebNavRail.jsx";
import OverlayPanel from "../components/OverlayPanel.jsx";
import HomeScreen from "../screens/HomeScreen.jsx";
import SystemsScreen from "../screens/SystemsScreen.jsx";
import SystemDetail from "../screens/SystemDetail.jsx";
import TasksScreen from "../screens/TasksScreen.jsx";
import ImportTasksScreen from "../screens/ImportTasksScreen.jsx";
import CostsScreen from "../screens/CostsScreen.jsx";
import ExpenseLogScreen from "../screens/ExpenseLogScreen.jsx";
import DocsScreen from "../screens/DocsScreen.jsx";
import SystemDocsScreen from "../screens/SystemDocsScreen.jsx";
import AccountScreen from "../screens/AccountScreen.jsx";
import AccountDetailsScreen from "../screens/AccountDetailsScreen.jsx";
import ChangeEmailScreen from "../screens/ChangeEmailScreen.jsx";
import DeleteAccountScreen from "../screens/DeleteAccountScreen.jsx";
import HouseDetailsScreen from "../screens/HouseDetailsScreen.jsx";
import SupportScreen from "../screens/SupportScreen.jsx";
import SupportMessageScreen from "../screens/SupportMessageScreen.jsx";
import FurnitureScreen from "../screens/FurnitureScreen.jsx";
import ItemFormScreen from "../screens/ItemFormScreen.jsx";
import PlanScreen from "../screens/PlanScreen.jsx";
import EnergyAuditScreen from "../screens/EnergyAuditScreen.jsx";
import UpgradeSystemScreen from "../screens/UpgradeSystemScreen.jsx";
import CompleteTaskScreen from "../screens/CompleteTaskScreen.jsx";
import AskAssistantScreen from "../screens/AskAssistantScreen.jsx";
import ReportProblemScreen from "../screens/ReportProblemScreen.jsx";
import HouseReportsScreen from "../screens/HouseReportsScreen.jsx";
import { ChatProvider } from "../lib/chat-context.jsx";

// Drops the animation class (and its will-change hint) once the slide-in
// finishes, since leaving it applied causes touch targets underneath to miss
// their first tap on iOS Safari until something else triggers a repaint.
// Tabs that have migrated to the desktop-first web shell. Every other tab
// (currently just "furniture", which has no nav entry at all) still falls
// through to the legacy app-shell below.
const WEB_TABS = new Set(["home", "systems", "tasks", "costs", "docs", "account"]);

// Pushed-screen kinds wide enough (a chat thread, a report preview, a long
// form) to need the overlay panel's wide preset instead of the standard
// form width.
const WIDE_FORM_KINDS = new Set(["askAssistant", "houseReports", "energyAudit", "expenseLog", "system"]);

// Screen-reader label for the overlay panel; the visible heading comes from
// each screen's own content, so this never shows on screen.
const FORM_PANEL_LABELS = {
  completeTask: "Complete task",
  task: "Task",
  expense: "Expense",
  doc: "Document",
  furniture: "Furniture",
  reportProblem: "Report a problem",
  upgradeSystem: "Upgrade a system",
  system: "System",
  houseReports: "House report",
  askAssistant: "Ask AI",
  plan: "Plan & membership",
  energyAudit: "Energy audit",
  importTasks: "Import tasks",
  expenseLog: "Expense log",
  systemDocs: "Documents",
  "account:details": "Account details",
  "account:changeEmail": "Change email",
  "account:delete": "Delete account",
  "account:house": "House details",
  "account:support": "Support",
  "account:supportMessage": "Support message",
};

function AnimatedScreen({ direction, children }) {
  const [animating, setAnimating] = useState(true);
  return (
    <div
      className={animating ? (direction === "right" ? "tab-slide-right" : "tab-slide-left") : ""}
      onAnimationEnd={() => setAnimating(false)}
    >
      {children}
    </div>
  );
}

export default function MyHouseOS() {
  const [session, setSession] = useState(undefined); // undefined = loading, null = signed out
  const [passwordRecovery, setPasswordRecovery] = useState(false);
  const [dataLoaded, setDataLoaded] = useState(false);

  const [tab, setTab] = useState("home");
  const [slideDirection, setSlideDirection] = useState("right");
  const [systems, setSystems] = useState([]);
  const [tasks, setTasks] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [documents, setDocuments] = useState([]);
  const [furniture, setFurniture] = useState([]);
  const [warranties, setWarranties] = useState([]);
  const [systemProblems, setSystemProblems] = useState([]);
  const [energyChecks, setEnergyChecks] = useState([]);
  const [selectedSystem, setSelectedSystem] = useState(null);
  // Stack of pushed screens ({ kind, item, hint }), so a feature (e.g. Account) can push
  // several levels deep (hub -> details -> edit) instead of being limited to one slot.
  const [screenStack, setScreenStack] = useState([]);
  const formItem = screenStack.length ? screenStack[screenStack.length - 1] : null;
  const [profile, setProfile] = useState(null);

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setSession(data.session));
    const { data: listener } = supabase.auth.onAuthStateChange((event, next) => {
      setSession(next);
      if (event === "PASSWORD_RECOVERY") setPasswordRecovery(true);
    });
    return () => listener.subscription.unsubscribe();
  }, []);

  useEffect(() => {
    if (!session) {
      setDataLoaded(false);
      setSystems([]);
      setTasks([]);
      setExpenses([]);
      setDocuments([]);
      setFurniture([]);
      setWarranties([]);
      setSystemProblems([]);
      setEnergyChecks([]);
      setProfile(null);
      return;
    }

    let cancelled = false;
    (async () => {
      const fallbackName = session.user.email?.split("@")[0] || "New user";
      const [all, profileRow, checksResult] = await Promise.all([
        loadAllData(),
        loadProfile(session.user.id, fallbackName),
        loadEnergyChecks().catch((err) => {
          console.error("Failed to load energy checks (has the 0006_energy_checks migration been run?):", err);
          return [];
        }),
      ]);
      if (cancelled) return;
      setSystems(all.systems);
      setTasks(all.tasks);
      setExpenses(all.expenses);
      setDocuments(all.documents);
      setFurniture(all.furniture);
      setWarranties(all.warranties);
      setSystemProblems(all.systemProblems);
      setEnergyChecks(checksResult);
      setProfile({ ...profileRow, email: session.user.email, memberSince: session.user.created_at });
      setDataLoaded(true);
    })();
    return () => {
      cancelled = true;
    };
  }, [session]);

  const systemById = (id) => systems.find((s) => s.id === id);
  // An upgraded system is archived rather than deleted (its history stays
  // intact), so every active-only list/picker/count/forecast works off this
  // instead of the raw `systems` array - systemById above is the exception,
  // since an archived system's own page must still be reachable.
  const activeSystems = useMemo(() => systems.filter((s) => !s.archived), [systems]);

  const upcomingTasks = useMemo(
    () =>
      tasks
        .filter((t) => !t.completed)
        .slice()
        .sort((a, b) => {
          if (a.reopenedAt || b.reopenedAt) {
            return (b.reopenedAt || 0) - (a.reopenedAt || 0);
          }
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

  // Plain-language breakdown behind the "Next 12 months" figure: each of the
  // two years it blends, split into its everyday-spending base versus any big
  // system replacements due that year.
  function yearBreakdown(f) {
    if (!f) return null;
    const bigCost = f.systems.reduce((s, sys) => s + (sys.replacementCost || 0), 0);
    return {
      year: f.year,
      amount: f.amount,
      base: f.amount - bigCost,
      replacements: f.systems.map((sys) => ({ id: sys.id, name: systemName(sys), cost: sys.replacementCost })),
    };
  }
  const next12moBreakdown = { thisYear: yearBreakdown(forecast[0]), nextYear: yearBreakdown(forecast[1]) };

  // Same per-year breakdown, but for every year the monthly reserve spreads
  // across.
  const monthlyReserveBreakdown = {
    years: forecast.map(yearBreakdown),
    totalAmount: forecast.reduce((s, f) => s + f.amount, 0),
    months: forecast.length * 12,
  };

  function goToTab(next) {
    setSlideDirection(TAB_ORDER.indexOf(next) >= TAB_ORDER.indexOf(tab) ? "right" : "left");
    setTab(next);
  }

  function openSystem(s) {
    setSlideDirection("right");
    setSelectedSystem(s);
  }

  function closeSystem() {
    setSlideDirection("left");
    setSelectedSystem(null);
  }

  function pushScreen(frame) {
    setSlideDirection("right");
    setScreenStack((s) => [...s, frame]);
  }

  function popScreen() {
    setSlideDirection("left");
    setScreenStack((s) => s.slice(0, -1));
  }

  function openAdd(kind, hint) {
    pushScreen({ kind, item: null, hint });
  }

  function openEdit(kind, item) {
    pushScreen({ kind, item });
  }

  function openCompleteTask(task) {
    pushScreen({ kind: "completeTask", item: task });
  }

  function openAskAssistant(opts) {
    pushScreen({ kind: "askAssistant", ...opts });
  }

  function openReportProblem() {
    pushScreen({ kind: "reportProblem" });
  }

  // Opens the chat a reported problem started, from that problem's row on the
  // system's own page - AskAssistantScreen does the actual lookup (it's the
  // one with access to the saved conversations).
  function openProblemChat(problem, sys) {
    openAskAssistant({ openProblem: { problem, systemName: systemName(sys) } });
  }

  function openHouseReports() {
    pushScreen({ kind: "houseReports" });
  }

  function openPlan() {
    pushScreen({ kind: "plan", item: null });
  }

  function openEnergyAudit() {
    pushScreen({ kind: "energyAudit", item: null });
  }

  function openUpgradeSystem() {
    pushScreen({ kind: "upgradeSystem" });
  }

  function openImportTasks() {
    pushScreen({ kind: "importTasks" });
  }

  function openExpenseLog(filter) {
    pushScreen({ kind: "expenseLog", filterSystemId: filter?.systemId || null, filterYear: filter?.year || null });
  }

  function openSystemDocs(sys) {
    pushScreen({ kind: "systemDocs", docSystem: sys });
  }

  function openGeneralDocs() {
    pushScreen({ kind: "systemDocs", docSystem: null });
  }

  function openAccountDetails() {
    pushScreen({ kind: "account:details" });
  }

  function openChangeEmail() {
    pushScreen({ kind: "account:changeEmail" });
  }

  function openDeleteAccount() {
    pushScreen({ kind: "account:delete" });
  }

  function openHouseDetails() {
    pushScreen({ kind: "account:house" });
  }

  function openSupport() {
    pushScreen({ kind: "account:support" });
  }

  function openSupportMessage(supportType) {
    pushScreen({ kind: "account:supportMessage", supportType });
  }

  async function changeAvatar(patch) {
    const updated = await saveProfileRow(session.user.id, { ...profile, ...patch });
    setProfile((p) => ({ ...p, ...updated }));
  }

  async function handleDeleteAccount() {
    await deleteAccount();
  }

  async function handleSupportSubmit(supportType, message, category, photoUrls) {
    await submitSupportMessage({ type: supportType, category, message, photoUrls });
    closeForm();
  }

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
    return profile.plan === "free" && activeSystems.length >= FREE_SYSTEM_LIMIT;
  }

  function handleAddSystem() {
    if (addSystemAtLimit()) {
      openPlan();
      return;
    }
    openAdd("system");
  }

  // An upgrade that replaces a tracked system is a net-zero swap (one retired,
  // one added), so it skips the free-plan limit check that a genuinely new
  // system still gets.
  function pickUpgradeNew() {
    if (addSystemAtLimit()) return openPlan();
    pushScreen({ kind: "system", item: null });
  }

  function pickUpgradeReplacement(sys) {
    pushScreen({ kind: "system", item: null, replacesSystem: sys });
  }

  function closeForm() {
    popScreen();
  }

  // Reopening is a plain update; completing goes through the complete_task
  // database function, which also schedules a recurring task's next
  // occurrence as a new row (so this one still shows under Completed as
  // something actually done), in one transaction.
  async function toggleTask(id, completedDate) {
    const t = tasks.find((t) => t.id === id);
    if (t.completed) {
      const updated = await db.tasks.setCompleted(id, false, Date.now());
      setTasks((ts) => ts.map((t) => (t.id === id ? updated : t)));
      return;
    }
    const { task, nextTask } = await db.tasks.complete(id, completedDate || TODAY.toISOString().slice(0, 10));
    setTasks((ts) => [...ts.map((x) => (x.id === id ? task : x)), ...(nextTask ? [nextTask] : [])]);
  }

  // Reached from CompleteTaskScreen. `cost`, when given, logs an expense
  // (even a $0 one, just to keep the time-spent data point) linked back to
  // this task, and - when a receipt/invoice photo was attached - a document
  // under "Maintenance Invoice" linked the same way.
  async function completeTaskWithCost(id, cost, completedDate) {
    const t = tasks.find((x) => x.id === id);
    const date = completedDate || TODAY.toISOString().slice(0, 10);
    if (cost) {
      const partsCost = cost.partsCost ? Number(cost.partsCost) : null;
      const laborCost = cost.laborCost ? Number(cost.laborCost) : null;
      const createdExpense = await db.expenses.add({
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
      setExpenses((es) => [...es, createdExpense]);
      if (cost.receiptPhotoUrl) {
        const createdDoc = await db.documents.add({
          systemId: t?.systemId || null,
          taskId: id,
          type: "Maintenance Invoice",
          label: t?.title ? `${t.title} Invoice` : "Maintenance Invoice",
          photoUrl: cost.receiptPhotoUrl,
        });
        setDocuments((ds) => [...ds, createdDoc]);
      }
    }
    await toggleTask(id, date);
    closeForm();
  }

  // Removing a completed task from the Completed tab means "this didn't
  // happen" - it reopens the task (restoring its original, now-overdue due
  // date) rather than just deleting the log entry. For a recurring task,
  // completing it already spawned its next occurrence as a separate row (see
  // toggleTask), so that spawned row is deleted too. Also reverts whatever
  // completing it logged: the expense and any receipt photo filed as a
  // Maintenance Invoice.
  async function undoTaskCompletion(id) {
    const t = tasks.find((x) => x.id === id);
    if (!t) return;
    if (t.recurrence) {
      const nextDueDate = nextDueAfterCompletion(t.dueDate, t.recurrence, t.completedDate);
      const spawned = tasks.find(
        (x) => x.id !== id && !x.completed && x.title === t.title && x.systemId === t.systemId && x.recurrence === t.recurrence && x.dueDate === nextDueDate
      );
      if (spawned) await deleteTask(spawned.id);
    }
    for (const e of expenses.filter((x) => x.taskId === id)) await deleteExpense(e.id);
    for (const d of documents.filter((x) => x.taskId === id)) await deleteDocument(d.id);
    await toggleTask(id);
  }

  async function addTask(title, dueDate, systemId, recurrence, notes) {
    const created = await db.tasks.add({ title, dueDate, systemId, completed: false, recurrence: recurrence || null, notes: notes || null });
    setTasks((ts) => [...ts, created]);
    closeForm();
  }

  async function importTasks(systemId, defs) {
    const created = await Promise.all(
      defs.map((d) => db.tasks.add({ title: d.title, dueDate: d.startDate, systemId, recurrence: d.recurrence || null, completed: false }))
    );
    setTasks((ts) => [...ts, ...created]);
  }

  async function updateTask(id, patch) {
    const current = tasks.find((t) => t.id === id);
    const updated = await db.tasks.update(id, { ...current, ...patch });
    setTasks((ts) => ts.map((t) => (t.id === id ? updated : t)));
    closeForm();
  }

  async function deleteTask(id) {
    await db.tasks.remove(id);
    setTasks((ts) => ts.filter((t) => t.id !== id));
    closeForm();
  }

  async function addExpense(amount, category, note, systemId) {
    const created = await db.expenses.add({ amount, category, note, systemId, date: TODAY.toISOString().slice(0, 10) });
    setExpenses((es) => [...es, created]);
    closeForm();
  }

  async function updateExpense(id, patch) {
    const current = expenses.find((e) => e.id === id);
    const updated = await db.expenses.update(id, { ...current, ...patch });
    setExpenses((es) => es.map((e) => (e.id === id ? updated : e)));
    closeForm();
  }

  async function deleteExpense(id) {
    await db.expenses.remove(id);
    setExpenses((es) => es.filter((e) => e.id !== id));
    closeForm();
  }

  async function addDocument(label, type, systemId, photoUrl) {
    const created = await db.documents.add({ label, type, systemId, photoUrl: photoUrl || null });
    setDocuments((ds) => [...ds, created]);
    closeForm();
  }

  async function updateDocument(id, patch) {
    const current = documents.find((d) => d.id === id);
    const updated = await db.documents.update(id, { ...current, ...patch });
    setDocuments((ds) => ds.map((d) => (d.id === id ? updated : d)));
    closeForm();
  }

  async function deleteDocument(id) {
    await db.documents.remove(id);
    setDocuments((ds) => ds.filter((d) => d.id !== id));
    closeForm();
  }

  // Same, but for deleting a document from within the Documents tab's own
  // category view (SystemDocsScreen) rather than from ItemFormScreen's own
  // delete button - that view stays open afterward instead of popping back.
  async function deleteDocumentInline(id) {
    await db.documents.remove(id);
    setDocuments((ds) => ds.filter((d) => d.id !== id));
  }

  async function addFurniture(item) {
    const created = await db.furniture.add(item);
    setFurniture((fs) => [...fs, created]);
    closeForm();
  }

  async function updateFurniture(id, patch) {
    const current = furniture.find((f) => f.id === id);
    const updated = await db.furniture.update(id, { ...current, ...patch });
    setFurniture((fs) => fs.map((f) => (f.id === id ? updated : f)));
    closeForm();
  }

  async function deleteFurniture(id) {
    await db.furniture.remove(id);
    setFurniture((fs) => fs.filter((f) => f.id !== id));
    closeForm();
  }

  async function upsertFilterTask(unit, days, reschedule) {
    const dueDate = new Date(TODAY.getTime() + days * 86400000).toISOString().slice(0, 10);
    const existing = tasks.find((t) => t.systemId === unit.id && t.title === FILTER_TASK_TITLE && !t.completed);
    if (existing) {
      if (!reschedule) return;
      const updated = await db.tasks.update(existing.id, { ...existing, dueDate });
      setTasks((ts) => ts.map((t) => (t.id === existing.id ? updated : t)));
    } else {
      const created = await db.tasks.add({ title: FILTER_TASK_TITLE, dueDate, systemId: unit.id, completed: false });
      setTasks((ts) => [...ts, created]);
    }
  }

  async function syncFilterReminder(sys) {
    if (sys.category !== "hvac_indoor" || !sys.filterSize) return;
    const days = FILTER_OPTIONS.find((f) => f.key === sys.filterSize)?.days;
    if (days) await upsertFilterTask(sys, days, true);
  }

  // Split from addSystem below so the HVAC "add both units" batch can create
  // two systems in a row without the form closing after the first one.
  async function addSystemSilent(sys) {
    const created = await db.systems.add(sys);
    setSystems((ss) => [...ss, created]);
    await syncFilterReminder(created);
    return created;
  }

  async function addSystem(sys) {
    const created = await addSystemSilent(sys);
    closeForm();
    return created;
  }

  async function updateSystem(id, patch) {
    const current = systems.find((s) => s.id === id);
    const updated = await db.systems.update(id, { ...current, ...patch });
    setSystems((ss) => ss.map((s) => (s.id === id ? updated : s)));
    setSelectedSystem((cur) => (cur && cur.id === id ? updated : cur));
    await syncFilterReminder(updated);
    closeForm();
    return updated;
  }

  async function archiveSystem(id, archived) {
    const current = systems.find((s) => s.id === id);
    const updated = await db.systems.update(id, { ...current, archived });
    setSystems((ss) => ss.map((s) => (s.id === id ? updated : s)));
    return updated;
  }

  // An upgrade archives the old system *first*: the free-plan limit is
  // enforced when the new one is inserted, and the one being replaced still
  // counts against it until archived - so adding the new one first would
  // fail for anyone already at the limit, even though the swap leaves the
  // count unchanged. If the add then fails, the old one is restored so a
  // failed upgrade never leaves the user with nothing.
  async function addSystemReplacing(payload, replacesId) {
    await archiveSystem(replacesId, true);
    try {
      return await addSystem(payload);
    } catch (err) {
      await archiveSystem(replacesId, false).catch(() => {});
      throw err;
    }
  }

  async function attachManualDocument(systemId, brand, model, manualUrl) {
    const created = await db.documents.add({ label: `${brand} ${model} Manual`, type: "Manual", systemId, photoUrl: manualUrl });
    setDocuments((ds) => [...ds, created]);
  }

  async function addWarranty(systemId, type, expirationDate, estimated) {
    const created = await db.warranties.add({ systemId, type, expirationDate, estimated });
    setWarranties((ws) => [...ws, created]);
    return created;
  }

  async function addSystemProblem(systemId, description) {
    const created = await db.systemProblems.add({ systemId, description });
    setSystemProblems((ps) => [...ps, created]);
    return created;
  }

  // Reached from ReportProblemScreen: logs the problem against the chosen
  // system, then hands off to the AI chat, already sent as the first message
  // of a fresh conversation.
  async function handleReportProblem(sys, description) {
    const problem = await addSystemProblem(sys.id, description);
    closeForm();
    openAskAssistant({
      initialInput: problemMessage(systemName(sys), description),
      autoSend: true,
      startNew: true,
      problemId: problem.id,
    });
  }

  async function deleteWarranty(id) {
    await db.warranties.remove(id);
    setWarranties((ws) => ws.filter((w) => w.id !== id));
  }

  // Deleting a system never silently decides what happens to its documents
  // or open tasks - the DB detaches them (system_id -> null) by default, and
  // the caller can additionally ask to delete them outright (see
  // DeleteSystemModal). Completed tasks and expenses always just detach.
  async function deleteSystem(id, { deleteDocuments = false, deleteTasks = false } = {}) {
    if (deleteTasks) {
      for (const t of tasks.filter((t) => t.systemId === id)) await db.tasks.remove(t.id);
    }
    if (deleteDocuments) {
      for (const d of documents.filter((d) => d.systemId === id)) await db.documents.remove(d.id);
    }
    await db.systems.remove(id);
    setSystems((ss) => ss.filter((s) => s.id !== id));
    setTasks((ts) => (deleteTasks ? ts.filter((t) => t.systemId !== id) : ts.map((t) => (t.systemId === id ? { ...t, systemId: null } : t))));
    setDocuments((ds) => (deleteDocuments ? ds.filter((d) => d.systemId !== id) : ds.map((d) => (d.systemId === id ? { ...d, systemId: null } : d))));
    setExpenses((es) => es.map((e) => (e.systemId === id ? { ...e, systemId: null } : e)));
    setWarranties((ws) => ws.filter((w) => w.systemId !== id)); // cascade-deleted server-side with the system
    setSlideDirection("left");
    setSelectedSystem(null);
    setScreenStack([]);
  }

  async function saveProfile(next) {
    const updated = await saveProfileRow(session.user.id, { ...profile, ...next });
    setProfile((p) => ({ ...p, ...updated }));
    closeForm();
  }

  async function selectPlan(planId) {
    if (planId === "free") {
      const url = await createPortalSession();
      window.location.href = url;
      return;
    }
    const url = await createCheckoutSession(planId);
    window.location.href = url;
  }

  async function manageBilling() {
    const url = await createPortalSession();
    window.location.href = url;
  }

  function signOut() {
    supabase.auth.signOut();
  }

  if (session === undefined) return null;

  if (passwordRecovery) {
    return (
      <div className="app-shell">
        <div
          className="px-4 pb-4"
          style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", overflowY: "auto", paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}
        >
          <ResetPasswordScreen onDone={() => setPasswordRecovery(false)} />
        </div>
      </div>
    );
  }

  if (!session) {
    return (
      <div className="app-shell">
        <div
          className="px-4 pb-4"
          style={{ flex: 1, display: "flex", flexDirection: "column", justifyContent: "center", overflowY: "auto", paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}
        >
          <AuthScreen />
        </div>
      </div>
    );
  }

  if (!dataLoaded) return null;

  // Every formItem kind reachable from anywhere maps to the same screen
  // component whether it's shown full-screen (legacy app-shell, below) or
  // inside Home's overlay panel (web-shell, above) - only the surrounding
  // chrome differs, never this routing.
  function renderFormScreen() {
    return formItem?.kind === "plan" ? (
            <PlanScreen currentPlan={profile.plan} onBack={closeForm} onSelectPlan={selectPlan} onManageBilling={manageBilling} />
          ) : formItem?.kind === "energyAudit" ? (
            <EnergyAuditScreen
              systems={systems}
              energyChecks={energyChecks}
              tasks={tasks}
              onBack={closeForm}
              onUpdateCheck={updateEnergyCheck}
              onCreateTask={createQuickTask}
            />
          ) : formItem?.kind === "upgradeSystem" ? (
            <UpgradeSystemScreen systems={activeSystems} onBack={closeForm} onPickNew={pickUpgradeNew} onPickReplacement={pickUpgradeReplacement} />
          ) : formItem?.kind === "importTasks" ? (
            <ImportTasksScreen systems={activeSystems} tasks={tasks} onBack={closeForm} onImport={importTasks} />
          ) : formItem?.kind === "expenseLog" ? (
            <ExpenseLogScreen
              expenses={expenses}
              systemById={systemById}
              filterSystemId={formItem.filterSystemId}
              filterYear={formItem.filterYear}
              onBack={closeForm}
              onEdit={(e) => openEdit("expense", e)}
            />
          ) : formItem?.kind === "systemDocs" ? (
            <SystemDocsScreen
              title={formItem.docSystem ? systemName(formItem.docSystem) : "General"}
              documents={formItem.docSystem ? documents.filter((d) => d.systemId === formItem.docSystem.id) : documents.filter((d) => !d.systemId)}
              onBack={closeForm}
              onEdit={(d) => openEdit("doc", d)}
              onDelete={deleteDocumentInline}
            />
          ) : formItem?.kind === "completeTask" ? (
            <CompleteTaskScreen
              task={formItem.item}
              sys={formItem.item.systemId ? systemById(formItem.item.systemId) : null}
              onBack={closeForm}
              onComplete={(cost, completedDate) => completeTaskWithCost(formItem.item.id, cost, completedDate)}
            />
          ) : formItem?.kind === "askAssistant" ? (
            <ChatProvider userId={session.user.id}>
              <AskAssistantScreen
                onBack={closeForm}
                onUpgrade={openPlan}
                name={profile.name}
                isFreePlan={profile.plan === "free"}
                initialInput={formItem.initialInput}
                autoSend={formItem.autoSend}
                startNew={formItem.startNew}
                problemId={formItem.problemId}
                openProblem={formItem.openProblem}
              />
            </ChatProvider>
          ) : formItem?.kind === "reportProblem" ? (
            <ReportProblemScreen systems={activeSystems} onBack={closeForm} onSubmit={handleReportProblem} />
          ) : formItem?.kind === "houseReports" ? (
            <HouseReportsScreen
              onBack={closeForm}
              profile={profile}
              systems={systems}
              tasks={tasks}
              expenses={expenses}
              documents={documents}
              warranties={warranties}
              furniture={furniture}
            />
          ) : formItem?.kind === "account:details" ? (
            <AccountDetailsScreen profile={profile} onBack={closeForm} onSave={saveProfile} onChangeEmail={openChangeEmail} />
          ) : formItem?.kind === "account:changeEmail" ? (
            <ChangeEmailScreen currentEmail={profile.email} onBack={closeForm} />
          ) : formItem?.kind === "account:delete" ? (
            <DeleteAccountScreen
              email={profile.email}
              plan={profile.plan}
              counts={{ systems: systems.length, tasks: tasks.filter((t) => !t.completed).length, expenses: expenses.length, documents: documents.length }}
              onBack={closeForm}
              onDelete={handleDeleteAccount}
            />
          ) : formItem?.kind === "account:house" ? (
            <HouseDetailsScreen profile={profile} onBack={closeForm} onSave={saveProfile} />
          ) : formItem?.kind === "account:support" ? (
            <SupportScreen
              onBack={closeForm}
              onContact={() => { window.location.href = "mailto:support@myhouseos.com"; }}
              onReportBug={() => openSupportMessage("bug")}
              onFeedback={() => openSupportMessage("feedback")}
            />
          ) : formItem?.kind === "account:supportMessage" ? (
            <SupportMessageScreen
              type={formItem.supportType}
              onBack={closeForm}
              onSubmit={(message, category, photoUrls) => handleSupportSubmit(formItem.supportType, message, category, photoUrls)}
            />
          ) : formItem ? (
            <ItemFormScreen
              kind={formItem.kind}
              item={formItem.item}
              hint={formItem.replacesSystem ? `Replacing ${formItem.replacesSystem.brand} ${formItem.replacesSystem.model} — it'll be archived once you save.` : formItem.hint}
              replacesSystem={formItem.replacesSystem || null}
              systems={activeSystems}
              onBack={closeForm}
              onAddTask={addTask}
              onUpdateTask={updateTask}
              onDeleteTask={deleteTask}
              onAddExpense={addExpense}
              onUpdateExpense={updateExpense}
              onDeleteExpense={deleteExpense}
              onAddDocument={addDocument}
              onUpdateDocument={updateDocument}
              onDeleteDocument={deleteDocument}
              onAddSystem={formItem.replacesSystem ? (payload) => addSystemReplacing(payload, formItem.replacesSystem.id) : addSystem}
              onAddSystemSilent={addSystemSilent}
              onAttachManual={attachManualDocument}
              onUpdateSystem={updateSystem}
              onDeleteSystem={deleteSystem}
              onOpenSystem={(sys) => {
                closeForm();
                goToTab("systems");
                openSystem(sys);
              }}
              linkedTasks={formItem.item ? tasks.filter((t) => t.systemId === formItem.item.id && !t.completed) : []}
              linkedDocuments={formItem.item ? documents.filter((d) => d.systemId === formItem.item.id) : []}
              warranties={formItem.item ? warranties.filter((w) => w.systemId === formItem.item.id) : []}
              onAddWarranty={addWarranty}
              onDeleteWarranty={deleteWarranty}
              onAddFurniture={addFurniture}
              onUpdateFurniture={updateFurniture}
              onDeleteFurniture={deleteFurniture}
            />
          ) : null;
  }

  // Every tab in WEB_TABS renders in the wide desktop shell (binder nav
  // rail) instead of the legacy phone-card app-shell; any form it pushes
  // opens in the overlay panel on top of it instead of falling through to
  // the app-shell below. `pushScreen` never changes `tab`, so checking
  // `tab` alone already tells us which shell a given formItem belongs to.
  if (WEB_TABS.has(tab)) {
    return (
      <div className="web-shell">
        <WebNavRail
          active={tab}
          onChange={(t) => {
            goToTab(t);
            setSelectedSystem(null);
            setScreenStack([]);
          }}
        />
        <div className="web-main">
          {tab === "home" && (
            <HomeScreen
              upcomingTasks={upcomingTasks}
              systemById={systemById}
              systems={activeSystems}
              tasks={tasks}
              warranties={warranties}
              expenses={expenses}
              profile={profile}
              onOpenAccount={() => goToTab("account")}
              onOpenAssistant={openAskAssistant}
              onCompleteTask={openCompleteTask}
              onEditTask={(t) => openEdit("task", t)}
              onSelectSystem={openSystem}
              onNavigate={(target) => {
                if (target === "tasks" || target === "systems") goToTab(target);
                else if (target === "expense") openAdd("expense");
                else if (target === "upgrade") openUpgradeSystem();
                else if (target === "report") openHouseReports();
                else if (target === "problem") openReportProblem();
              }}
            />
          )}
          {tab === "systems" && !selectedSystem && (
            <SystemsScreen
              systems={activeSystems}
              tasks={tasks}
              onSelect={openSystem}
              onAdd={handleAddSystem}
              atLimit={addSystemAtLimit()}
            />
          )}
          {tab === "systems" && selectedSystem && (
            <SystemDetail
              sys={selectedSystem}
              tasks={tasks.filter((t) => t.systemId === selectedSystem.id && !t.completed)}
              documents={documents.filter((d) => d.systemId === selectedSystem.id)}
              warranties={warranties.filter((w) => w.systemId === selectedSystem.id)}
              problems={systemProblems.filter((p) => p.systemId === selectedSystem.id)}
              onBack={closeSystem}
              onEdit={() => openEdit("system", selectedSystem)}
              onEditTask={() => goToTab("tasks")}
              onEditDocument={() => openSystemDocs(selectedSystem)}
              onOpenProblem={(p) => openProblemChat(p, selectedSystem)}
            />
          )}
          {tab === "tasks" && (
            <TasksScreen
              tasks={upcomingTasks}
              completed={tasks.filter((t) => t.completed)}
              systemById={systemById}
              onRemoveCompleted={(t) => undoTaskCompletion(t.id)}
              onComplete={openCompleteTask}
              onEdit={(t) => openEdit("task", t)}
              onAddManual={() => openAdd("task")}
              onImportTasks={openImportTasks}
            />
          )}
          {tab === "costs" && (
            <CostsScreen
              expenses={expenses}
              systemById={systemById}
              spentThisYear={spentThisYear}
              next12mo={next12mo}
              next12moBreakdown={next12moBreakdown}
              monthlyReserve={monthlyReserve}
              monthlyReserveBreakdown={monthlyReserveBreakdown}
              onAdd={() => openAdd("expense")}
              onViewLog={openExpenseLog}
            />
          )}
          {tab === "docs" && (
            <DocsScreen
              documents={documents}
              systems={activeSystems}
              onSelectSystem={openSystemDocs}
              onSelectGeneral={openGeneralDocs}
              onAdd={() => openAdd("doc")}
            />
          )}
          {tab === "account" && (
            <AccountScreen
              profile={profile}
              onOpenDetails={openAccountDetails}
              onOpenHouseDetails={openHouseDetails}
              onManagePlan={openPlan}
              onOpenSupport={openSupport}
              onSignOut={signOut}
              onDeleteAccount={openDeleteAccount}
              onChangeAvatar={changeAvatar}
            />
          )}
        </div>
        <OverlayPanel
          open={!!formItem}
          onClose={closeForm}
          wide={formItem ? WIDE_FORM_KINDS.has(formItem.kind) : false}
          label={formItem ? FORM_PANEL_LABELS[formItem.kind] : undefined}
        >
          {formItem && (
            <AnimatedScreen key={`form:${formItem.kind}:${formItem.item?.id ?? "new"}`} direction={slideDirection}>
              {renderFormScreen()}
            </AnimatedScreen>
          )}
        </OverlayPanel>
      </div>
    );
  }

  return (
    <div className="app-shell">
      <div
        style={{ flex: 1, overflowY: "auto", overflowX: "hidden", position: "relative", paddingTop: "calc(1.25rem + env(safe-area-inset-top))" }}
        className="px-4 pb-4"
      >
        <AnimatedScreen
          key={formItem ? `${tab}:form:${formItem.kind}:${formItem.item?.id ?? "new"}` : selectedSystem ? `${tab}:system:${selectedSystem.id}` : tab}
          direction={slideDirection}
        >
          {renderFormScreen() || (
            <>
              {tab === "furniture" && (
                <FurnitureScreen
                  furniture={furniture}
                  onEdit={(f) => openEdit("furniture", f)}
                  onAdd={() => openAdd("furniture")}
                />
              )}
            </>
          )}
        </AnimatedScreen>
      </div>

      <TabBar
        active={tab}
        onChange={(t) => {
          goToTab(t);
          setSelectedSystem(null);
          setScreenStack([]);
        }}
      />
    </div>
  );
}
