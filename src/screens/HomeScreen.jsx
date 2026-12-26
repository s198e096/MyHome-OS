import { useRef, useState } from "react";
import { MessageCircle, AlertTriangle, Receipt, ArrowUpCircle, FileText, Wrench, Clock, CheckCircle2 } from "lucide-react";
import { PRIMARY, STATUS_COLOR, STATUS_BG, systemName } from "../lib/constants.js";
import { CURRENT_YEAR, CURRENT_MONTH, TODAY, daysUntil, money } from "../lib/forecast.js";
import { fmtPropertyName } from "../lib/address-format.js";
import { warrantyState } from "../lib/warranty-status.js";
import Avatar from "../components/Avatar.jsx";
import AnchoredMenu from "../components/AnchoredMenu.jsx";

const HOME_ACTIONS = [
  { value: "chat", label: "Chat with AI", description: "Ask anything about your home", icon: MessageCircle },
  { value: "problem", label: "Report a problem", description: "Something wrong with a system", icon: AlertTriangle },
  { value: "expense", label: "Report an expense", description: "Log what you spent", icon: Receipt },
  { value: "upgrade", label: "Upgrade a system", description: "Replace or improve a system", icon: ArrowUpCircle },
  { value: "report", label: "House Report", description: "Generate a full report", icon: FileText },
  { value: "request-service", label: "Request service", description: "Coming soon", icon: Wrench },
];

const TASK_MENU_OPTIONS = [
  { value: "complete", label: "Complete task" },
  { value: "edit", label: "Edit task" },
];

function filedSince(memberSince) {
  if (!memberSince) return null;
  return new Date(memberSince).toLocaleDateString(undefined, { month: "short", year: "numeric" });
}

// The cover sheet of the binder: the property's own summary page. Carries
// the one big number the rest of the dashboard exists to support.
function PropertySummary({ profile, estimatedValue, overdueCount, systemsCount }) {
  const since = filedSince(profile.memberSince);
  const greeting = overdueCount > 0 ? "Your home needs some attention" : "Your home is in great shape";
  return (
    <div className="binder-cover">
      <div className="binder-cover-stamp">Filed by AI</div>
      <div className="binder-cover-main">
        <div className="binder-cover-addr">{fmtPropertyName(profile.propertyName) || "Your home"}</div>
        <div className="binder-cover-meta">
          {[since && `On file since ${since}`, `${systemsCount} system${systemsCount === 1 ? "" : "s"} tracked`].filter(Boolean).join(" · ")}
        </div>
        <div className="binder-cover-greeting">{greeting}</div>
      </div>
      {estimatedValue != null && (
        <div className="binder-cover-value">
          <div className="binder-cover-num">{money(estimatedValue)}</div>
          <div className="binder-cover-lbl">Estimated home value</div>
        </div>
      )}
    </div>
  );
}

function BinderCard({ tab, tone, title, count, empty, children }) {
  return (
    <div className="binder-card">
      <span className={`binder-tab binder-tab-${tone}`}>{tab}</span>
      <div className="binder-card-head">
        <span>{title}</span>
        {count != null && <span className="binder-card-count">{count}</span>}
      </div>
      {empty ? <div className="binder-empty">{empty}</div> : children}
    </div>
  );
}

function TaskLine({ task: t, sys, onComplete, onPress, overdue }) {
  const days = overdue ? Math.abs(daysUntil(t.dueDate)) : null;
  return (
    <div className="binder-row">
      <button
        onClick={(e) => { e.stopPropagation(); onComplete(t); }}
        aria-label="Mark complete"
        className="binder-row-check"
      >
        <CheckCircle2 size={16} color={STATUS_COLOR.green} />
      </button>
      <button onClick={(e) => onPress(t, e.currentTarget)} className="binder-row-body">
        <div className="binder-row-title">{t.title}</div>
        <div className="binder-row-sub">{sys ? systemName(sys) : (t.duration || t.difficulty || "")}</div>
      </button>
      {overdue ? (
        <span className="binder-pill" style={{ color: STATUS_COLOR.red, background: STATUS_BG.red }}>{days}d overdue</span>
      ) : (
        <span className="binder-row-meta"><Clock size={11} />{t.duration || "soon"}</span>
      )}
    </div>
  );
}

function SystemAttentionLine({ sys, onSelect }) {
  return (
    <button onClick={() => onSelect(sys)} className="binder-row binder-row-button">
      <div className="binder-row-body" style={{ paddingLeft: 0 }}>
        <div className="binder-row-title">{systemName(sys)}</div>
        <div className="binder-row-sub">Warranty expired</div>
      </div>
      <span className="binder-pill" style={{ color: STATUS_COLOR.yellow, background: STATUS_BG.yellow }}>Needs attention</span>
    </button>
  );
}

function CostLine({ expense, sys }) {
  return (
    <div className="binder-row">
      <div className="binder-row-body" style={{ paddingLeft: 0 }}>
        <div className="binder-row-title">{expense.note || expense.category}</div>
        <div className="binder-row-sub">{sys ? systemName(sys) : expense.category} &middot; {new Date(`${expense.date}T00:00:00`).toLocaleDateString(undefined, { month: "short", day: "numeric" })}</div>
      </div>
      <span className="binder-row-meta">{money(expense.amount)}</span>
    </div>
  );
}

export default function HomeScreen({ upcomingTasks, systemById, systems, tasks, warranties, expenses, profile, onOpenAccount, onOpenAssistant, onNavigate, onCompleteTask, onEditTask, onSelectSystem }) {
  const actionsBtnRef = useRef(null);
  const [actionsOpen, setActionsOpen] = useState(false);
  const [requestServiceOpen, setRequestServiceOpen] = useState(false);
  const [taskMenu, setTaskMenu] = useState(null); // { task, anchorEl } | null

  function handleAction(value) {
    setActionsOpen(false);
    if (value === "expense") onNavigate("expense");
    else if (value === "upgrade") onNavigate("upgrade");
    else if (value === "report") onNavigate("report");
    else if (value === "request-service") setRequestServiceOpen(true);
    else if (value === "problem") onNavigate("problem");
    else onOpenAssistant();
  }

  function handleTaskMenuSelect(value) {
    const t = taskMenu?.task;
    setTaskMenu(null);
    if (!t) return;
    if (value === "complete") onCompleteTask(t);
    else onEditTask(t);
  }

  const activeSystems = systems.filter((s) => !s.archived);
  const overdueCount = tasks.filter((t) => !t.completed && daysUntil(t.dueDate) < 0).length;
  const isThisMonth = (dueDate) => {
    const d = new Date(`${dueDate}T00:00:00`);
    return d.getFullYear() === CURRENT_YEAR && d.getMonth() === CURRENT_MONTH;
  };
  const thisMonthTasks = upcomingTasks.filter((t) => isThisMonth(t.dueDate) && daysUntil(t.dueDate) >= 0);
  const overdueTasks = upcomingTasks.filter((t) => daysUntil(t.dueDate) < 0);
  const dueList = [...overdueTasks, ...thisMonthTasks].slice(0, 4);

  const systemsValue = activeSystems.reduce((s, sys) => s + (sys.replacementCost || 0), 0);
  const estimatedValue = profile.propertyValue != null ? profile.propertyValue + systemsValue : null;

  const todayKey = TODAY.toISOString().slice(0, 10);
  const attentionSystems = activeSystems
    .filter((s) => warrantyState(s, (warranties || []).filter((w) => w.systemId === s.id), todayKey).status === "expired")
    .slice(0, 4);

  const recentExpenses = (expenses || [])
    .slice()
    .sort((a, b) => (a.date < b.date ? 1 : -1))
    .slice(0, 4);
  const recentTotal = recentExpenses.reduce((s, e) => s + e.amount, 0);

  return (
    <div className="binder-home">
      <div className="binder-topbar">
        <div className="binder-topbar-title">Home</div>
        <div className="binder-topbar-actions">
          <button ref={actionsBtnRef} onClick={() => setActionsOpen(true)} className="binder-ask-btn">
            <MessageCircle size={14} />
            What would you like to do?
          </button>
          <button onClick={onOpenAccount}><Avatar profile={profile} size={34} /></button>
        </div>
      </div>

      <PropertySummary profile={profile} estimatedValue={estimatedValue} overdueCount={overdueCount} systemsCount={activeSystems.length} />

      <div className="binder-grid">
        <BinderCard
          tab="Tasks"
          tone="tasks"
          title="Upcoming & overdue"
          count={dueList.length}
          empty={dueList.length === 0 ? "Nothing due — nice work." : null}
        >
          <div className="binder-list">
            {dueList.map((t) => (
              <TaskLine
                key={t.id}
                task={t}
                sys={systemById(t.systemId)}
                onComplete={onCompleteTask}
                onPress={(task, anchorEl) => setTaskMenu({ task, anchorEl })}
                overdue={daysUntil(t.dueDate) < 0}
              />
            ))}
          </div>
          <button className="binder-card-link" onClick={() => onNavigate("tasks")}>View all tasks</button>
        </BinderCard>

        <BinderCard
          tab="Systems"
          tone="systems"
          title="Needs attention"
          count={attentionSystems.length}
          empty={attentionSystems.length === 0 ? "All systems are within warranty." : null}
        >
          <div className="binder-list">
            {attentionSystems.map((s) => (
              <SystemAttentionLine key={s.id} sys={s} onSelect={(sys) => { onNavigate("systems"); onSelectSystem && onSelectSystem(sys); }} />
            ))}
          </div>
          <button className="binder-card-link" onClick={() => onNavigate("systems")}>View all systems</button>
        </BinderCard>

        <BinderCard
          tab="Costs"
          tone="costs"
          title="Recent costs"
          count={recentExpenses.length ? money(recentTotal) : null}
          empty={recentExpenses.length === 0 ? "No costs logged yet." : null}
        >
          <div className="binder-list">
            {recentExpenses.map((e) => (
              <CostLine key={e.id} expense={e} sys={e.systemId ? systemById(e.systemId) : null} />
            ))}
          </div>
          <button className="binder-card-link" onClick={() => onNavigate("costs")}>View all costs</button>
        </BinderCard>
      </div>

      <AnchoredMenu
        open={actionsOpen}
        anchorEl={actionsBtnRef.current}
        align="end"
        width={300}
        label="What would you like to do?"
        onClose={() => setActionsOpen(false)}
      >
        {HOME_ACTIONS.map((a) => {
          const Icon = a.icon;
          return (
            <button
              key={a.value}
              role="menuitem"
              onClick={() => handleAction(a.value)}
              className="anchored-menu-item"
            >
              {Icon && (
                <span className="anchored-menu-icon">
                  <Icon size={17} color={PRIMARY} />
                </span>
              )}
              <span className="flex-1 min-w-0">
                <div className="anchored-menu-label">{a.label}</div>
                <div className="anchored-menu-desc">{a.description}</div>
              </span>
            </button>
          );
        })}
      </AnchoredMenu>

      <AnchoredMenu
        open={!!taskMenu}
        anchorEl={taskMenu?.anchorEl || null}
        align="start"
        width={190}
        label={taskMenu?.task?.title || "Task"}
        onClose={() => setTaskMenu(null)}
      >
        {TASK_MENU_OPTIONS.map((o) => (
          <button key={o.value} role="menuitem" onClick={() => handleTaskMenuSelect(o.value)} className="anchored-menu-item">
            <span className="anchored-menu-label">{o.label}</span>
          </button>
        ))}
      </AnchoredMenu>

      {requestServiceOpen && (
        <div
          className="fixed inset-0 flex items-center justify-center px-7"
          style={{ background: "rgba(22,36,15,0.35)", zIndex: 50 }}
          onClick={() => setRequestServiceOpen(false)}
        >
          <div className="bg-white rounded-2xl p-4 w-full" style={{ maxWidth: 360 }} onClick={(e) => e.stopPropagation()}>
            <div className="text-[17px] font-semibold text-stone-900 mb-2">Request service — coming soon</div>
            <div className="text-[14.5px] text-stone-600 mb-4" style={{ lineHeight: 1.6 }}>
              Soon you&apos;ll be able to request service right from the app: for a specific task or system, or by
              snapping a photo of something broken — or just something you&apos;d like worked on — to get bids from
              nearby handymen, technicians, and contractors.
            </div>
            <button onClick={() => setRequestServiceOpen(false)} className="w-full py-2.5 rounded-lg text-center text-white text-[15px] font-semibold" style={{ background: PRIMARY }}>
              Got it
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
