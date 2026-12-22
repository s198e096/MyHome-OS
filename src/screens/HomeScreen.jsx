import { useState } from "react";
import { Clock, CheckCircle2, MessageCircle, AlertTriangle, Receipt, ArrowUpCircle, FileText, Wrench } from "lucide-react";
import { PRIMARY, HERO_BG_TOP, HERO_BG_BOTTOM, STATUS_COLOR, systemName } from "../lib/constants.js";
import { CURRENT_YEAR, CURRENT_MONTH, daysUntil, money } from "../lib/forecast.js";
import { fmtPropertyName } from "../lib/address-format.js";
import Avatar from "../components/Avatar.jsx";
import ActionMenuModal from "../components/ActionMenuModal.jsx";
import SelectModal from "../components/SelectModal.jsx";

// "Report a problem" isn't built on the web yet (it's its own AI-chat-backed
// flow); everything else maps onto a screen that already exists here.
const HOME_ACTIONS = [
  { value: "chat", label: "Chat with AI", description: "Ask anything about your home", icon: MessageCircle },
  { value: "problem", label: "Report a problem", description: "Something wrong with a system", icon: AlertTriangle, disabled: true },
  { value: "expense", label: "Report an expense", description: "Log what you spent", icon: Receipt },
  { value: "upgrade", label: "Upgrade a system", description: "Replace or improve a system", icon: ArrowUpCircle },
  { value: "report", label: "House Report", description: "Generate a full report", icon: FileText },
  { value: "request-service", label: "Request service", description: "Coming soon", icon: Wrench },
];

function HomeHero({ todoCount, overdueCount, systemsCount, profile, estimatedValue, onOpenAccount, onOpenAssistant, onNavigate }) {
  const greeting = overdueCount > 0 ? "Your home needs\nsome attention" : "Your home is in\ngreat shape";
  const [actionsOpen, setActionsOpen] = useState(false);
  const [requestServiceOpen, setRequestServiceOpen] = useState(false);

  function handleAction(value) {
    setActionsOpen(false);
    if (value === "expense") onNavigate("expense");
    else if (value === "upgrade") onNavigate("upgrade");
    else if (value === "report") onNavigate("report");
    else if (value === "request-service") setRequestServiceOpen(true);
    else if (value === "problem") return; // not built yet - row is disabled
    else onOpenAssistant();
  }

  return (
    <div
      className="-mx-4 mb-5 px-4 pb-[18px]"
      style={{
        background: `linear-gradient(180deg, ${HERO_BG_TOP} 0%, ${HERO_BG_BOTTOM} 100%)`,
        borderRadius: "0 0 28px 28px",
        marginTop: "calc(-1.25rem - env(safe-area-inset-top))",
        paddingTop: "calc(1.25rem + env(safe-area-inset-top))",
      }}
    >
      <div className="flex items-center justify-between mb-3">
        <div className="flex-1 pr-3 min-w-0">
          <div className="text-[16px] font-bold truncate" style={{ color: PRIMARY }}>{fmtPropertyName(profile.propertyName) || "Home"}</div>
        </div>
        <button onClick={onOpenAccount} className="flex-shrink-0">
          <Avatar profile={profile} size={32} />
        </button>
      </div>

      <div className="text-center mb-4">
        {greeting.split("\n").map((line) => (
          <div key={line} className="text-[22px] font-bold" style={{ color: PRIMARY, lineHeight: "28px" }}>{line}</div>
        ))}
      </div>

      {estimatedValue != null && (
        <div className="text-center mb-4">
          <div className="text-[11px]" style={{ color: "#3B5169" }}>Estimated home value</div>
          <div className="text-[26px] font-bold" style={{ color: PRIMARY }}>{money(estimatedValue)}</div>
        </div>
      )}

      <div className="flex justify-center mb-4">
        <button
          onClick={() => setActionsOpen(true)}
          className="flex items-center justify-center gap-2 bg-white rounded-2xl px-5 py-3"
        >
          <span className="text-[15.5px] font-semibold" style={{ color: PRIMARY }}>What would you like to do?</span>
          <span className="flex-shrink-0" style={{ width: 16, height: 16, borderRadius: 8, background: "#F472B6" }} />
        </button>
      </div>

      <ActionMenuModal
        visible={actionsOpen}
        title="What would you like to do?"
        actions={HOME_ACTIONS}
        onSelect={handleAction}
        onClose={() => setActionsOpen(false)}
      />

      {requestServiceOpen && (
        <div
          className="fixed inset-0 flex items-center justify-center px-7"
          style={{ background: "rgba(22,36,15,0.35)", zIndex: 50 }}
          onClick={() => setRequestServiceOpen(false)}
        >
          <div className="bg-white rounded-2xl p-4 w-full" style={{ maxWidth: 340 }} onClick={(e) => e.stopPropagation()}>
            <div className="text-[15px] font-semibold text-stone-900 mb-2">Request service — coming soon</div>
            <div className="text-[12.5px] text-stone-600 mb-4" style={{ lineHeight: 1.6 }}>
              Soon you&apos;ll be able to request service right from the app: for a specific task or system, or by
              snapping a photo of something broken — or just something you&apos;d like worked on — to get bids from
              nearby handymen, technicians, and contractors.
            </div>
            <button onClick={() => setRequestServiceOpen(false)} className="w-full py-2.5 rounded-lg text-center text-white text-[13px] font-semibold" style={{ background: PRIMARY }}>
              Got it
            </button>
          </div>
        </div>
      )}

      <div className="rounded-2xl bg-white flex overflow-hidden">
        {[
          { label: "To-do", value: todoCount, tab: "tasks" },
          { label: "Overdue", value: overdueCount, tab: "tasks" },
          { label: "Systems", value: systemsCount, tab: "systems" },
        ].map((s, i) => (
          <button
            key={s.label}
            onClick={() => onNavigate(s.tab)}
            className="flex-1 text-center py-3"
            style={{ borderRight: i < 2 ? "1px solid #F0F0EA" : "none" }}
          >
            <div className="text-[18px] font-bold" style={{ color: PRIMARY }}>{s.value}</div>
            <div className="text-[11px] text-stone-500">{s.label}</div>
          </button>
        ))}
      </div>
    </div>
  );
}

function TaskRow({ task: t, sys, onComplete, onPress, overdue }) {
  const barColor = overdue ? STATUS_COLOR.red : daysUntil(t.dueDate) < 0 ? STATUS_COLOR.red : "#D8D5CB";
  const days = overdue ? Math.abs(daysUntil(t.dueDate)) : null;
  return (
    <div className="rounded-xl bg-white flex overflow-hidden" style={{ border: "1px solid #E0E8D3" }}>
      <div style={{ width: 4, background: barColor }} />
      <button onClick={() => onPress(t)} className="flex-1 min-w-0 text-left px-3 py-2.5">
        <div className="flex items-start gap-2.5">
          <button
            onClick={(e) => { e.stopPropagation(); onComplete(t); }}
            aria-label="Mark complete"
            className="rounded-full flex items-center justify-center flex-shrink-0"
            style={{ width: 26, height: 26, background: "#EAF1E3" }}
          >
            <CheckCircle2 size={17} color={STATUS_COLOR.green} />
          </button>
          <div className="flex-1 min-w-0">
            <div className="text-[14px] font-semibold text-stone-900">{t.title}</div>
            {sys && <div className="text-[12px] text-stone-400">{systemName(sys)}</div>}
          </div>
          {overdue && (
            <div className="text-[12px] font-semibold pl-2 flex-shrink-0" style={{ color: STATUS_COLOR.red }}>
              {days}d overdue
            </div>
          )}
        </div>
        {!overdue && (t.duration || t.difficulty) && (
          <div className="flex items-center gap-2 mt-2 pt-2" style={{ borderTop: "1px dashed #E7EEDB" }}>
            {t.duration && (
              <div className="flex items-center gap-1">
                <Clock size={12} color="#78716c" />
                <span className="text-[12px] text-stone-500">{t.duration}</span>
              </div>
            )}
            {t.duration && t.difficulty && <span className="text-stone-300">|</span>}
            {t.difficulty && <span className="text-[12px] text-stone-500">{t.difficulty}</span>}
          </div>
        )}
      </button>
    </div>
  );
}

function UpcomingTasksList({ tasks, systemById, onComplete, onPressTask }) {
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <div className="flex-1 min-w-0">
          <div className="text-[15px] font-bold text-stone-900">Upcoming tasks</div>
          <div className="text-[11.5px] text-stone-400">Due this month</div>
        </div>
        <div className="text-[13px] text-stone-400">{tasks.length}</div>
      </div>
      {tasks.length === 0 && (
        <div className="rounded-xl bg-white px-3 py-3" style={{ border: "1px solid #E0E8D3" }}>
          <div className="text-[13px] text-stone-400">No tasks require your attention this month.</div>
        </div>
      )}
      <div className="flex flex-col gap-2">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} sys={systemById(t.systemId)} onComplete={onComplete} onPress={onPressTask} />
        ))}
      </div>
    </div>
  );
}

function OverdueTasksList({ tasks, systemById, onComplete, onPressTask }) {
  return (
    <div className="mb-5">
      <div className="flex items-center justify-between mb-2">
        <div className="text-[15px] font-bold text-stone-900">Overdue tasks</div>
        <div className="text-[13px] text-stone-400">{tasks.length}</div>
      </div>
      {tasks.length === 0 && (
        <div className="rounded-xl bg-white px-3 py-3" style={{ border: "1px solid #E0E8D3" }}>
          <div className="text-[13px] text-stone-400">Nothing overdue — nice work.</div>
        </div>
      )}
      <div className="flex flex-col gap-2">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} sys={systemById(t.systemId)} onComplete={onComplete} onPress={onPressTask} overdue />
        ))}
      </div>
    </div>
  );
}

const TASK_MENU_OPTIONS = [
  { value: "complete", label: "Complete task" },
  { value: "edit", label: "Edit task" },
];

export default function HomeScreen({ upcomingTasks, systemById, systems, tasks, profile, onOpenAccount, onOpenAssistant, onNavigate, onCompleteTask, onEditTask }) {
  const [taskMenuTask, setTaskMenuTask] = useState(null);

  function handleTaskMenuSelect(value) {
    const t = taskMenuTask;
    setTaskMenuTask(null);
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
  // Mutually exclusive with the overdue list below: a task already overdue
  // shows there instead, even if its due date also falls in this month.
  const thisMonthTasks = upcomingTasks.filter((t) => isThisMonth(t.dueDate) && daysUntil(t.dueDate) >= 0);
  const overdueTasks = upcomingTasks.filter((t) => daysUntil(t.dueDate) < 0);
  // The "To-do" count: this month's tasks plus anything overdue (which may be
  // from an earlier month) - not every open task regardless of when it's due.
  const todoCount = thisMonthTasks.length + overdueTasks.length;

  const systemsValue = activeSystems.reduce((s, sys) => s + (sys.replacementCost || 0), 0);
  const estimatedValue = profile.propertyValue != null ? profile.propertyValue + systemsValue : null;

  return (
    <div>
      <HomeHero
        todoCount={todoCount}
        overdueCount={overdueCount}
        systemsCount={activeSystems.length}
        profile={profile}
        estimatedValue={estimatedValue}
        onOpenAccount={onOpenAccount}
        onOpenAssistant={onOpenAssistant}
        onNavigate={onNavigate}
      />

      <UpcomingTasksList tasks={thisMonthTasks} systemById={systemById} onComplete={onCompleteTask} onPressTask={setTaskMenuTask} />
      <OverdueTasksList tasks={overdueTasks} systemById={systemById} onComplete={onCompleteTask} onPressTask={setTaskMenuTask} />

      <SelectModal
        visible={!!taskMenuTask}
        title={taskMenuTask?.title || "Task"}
        options={TASK_MENU_OPTIONS}
        selectedValue={null}
        onSelect={handleTaskMenuSelect}
        onClose={() => setTaskMenuTask(null)}
      />
    </div>
  );
}
