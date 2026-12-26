import { useRef, useState } from "react";
import { Plus, Check, Repeat, Pencil, CheckCircle2, Undo2 } from "lucide-react";
import { STATUS_COLOR, systemShortName } from "../lib/constants.js";
import { daysUntil } from "../lib/forecast.js";
import AnchoredMenu from "../components/AnchoredMenu.jsx";
import TaskCalendar from "../components/TaskCalendar.jsx";

const ADD_OPTIONS = [
  { value: "manual", label: "Add task manually" },
  { value: "import", label: "Import common tasks for a system" },
];

const TABS = [
  { key: "open", label: "Tasks" },
  { key: "completed", label: "Completed" },
  { key: "calendar", label: "Calendar" },
];

// Groups by system (in whatever order each system's first task appears in
// the already due-date-sorted `tasks` list, so the most urgent system's
// group leads) rather than one flat chronological feed — otherwise
// completing a recurring task immediately surfaces its freshly-scheduled
// next occurrence in the same spot, which reads as if nothing happened.
function groupBySystem(tasks, systemById) {
  const groups = new Map();
  for (const t of tasks) {
    const key = t.systemId || "general";
    if (!groups.has(key)) {
      const sys = t.systemId ? systemById(t.systemId) : null;
      groups.set(key, { label: sys ? systemShortName(sys) : "General", tasks: [] });
    }
    groups.get(key).tasks.push(t);
  }
  return [...groups.values()];
}

function RowButton({ icon: Icon, label, color, onClick }) {
  return (
    <button onClick={onClick} className="flex items-center gap-1 rounded-lg px-2.5 py-1.5" style={{ background: "#F5F8F0" }}>
      <Icon size={12} color={color || "#5F5B50"} />
      <span className="text-[13px] font-semibold" style={{ color: color || "#5F5B50" }}>{label}</span>
    </button>
  );
}

export default function TasksScreen({ tasks, completed, systemById, onRemoveCompleted, onComplete, onEdit, onAddManual, onImportTasks }) {
  const [tab, setTab] = useState("open");
  const addBtnRef = useRef(null);
  const [addMenuOpen, setAddMenuOpen] = useState(false);
  const [confirmingUndoId, setConfirmingUndoId] = useState(null);

  const openGroups = groupBySystem(tasks, systemById);
  const completedGroups = groupBySystem(completed, systemById);

  function handleAddOption(value) {
    setAddMenuOpen(false);
    if (value === "import") onImportTasks();
    else onAddManual();
  }

  // Undoing a completion reverts its logged cost and receipt too, so it needs
  // the same "tap again to confirm" guard as the other delete-like actions in
  // this app, rather than firing on a single tap.
  function handleUndo(t) {
    if (confirmingUndoId !== t.id) {
      setConfirmingUndoId(t.id);
      return;
    }
    setConfirmingUndoId(null);
    onRemoveCompleted(t);
  }

  return (
    <div className="binder-page">
      <div className="binder-page-head">
        <div className="binder-page-title">Tasks</div>
        <button ref={addBtnRef} onClick={() => setAddMenuOpen(true)} className="binder-page-action">
          <Plus size={15} />
          Add task
        </button>
      </div>

      <AnchoredMenu open={addMenuOpen} anchorEl={addBtnRef.current} align="end" width={250} label="Add task" onClose={() => setAddMenuOpen(false)}>
        {ADD_OPTIONS.map((o) => (
          <button key={o.value} role="menuitem" onClick={() => handleAddOption(o.value)} className="anchored-menu-item">
            <span className="anchored-menu-label">{o.label}</span>
          </button>
        ))}
      </AnchoredMenu>

      <div className="binder-segment">
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className={`binder-segment-item${tab === t.key ? " binder-segment-item-active" : ""}`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === "open" && (
        <>
          {tasks.length === 0 && <div className="binder-section binder-section-empty">No open tasks.</div>}

          {openGroups.map(({ label, tasks: groupTasks }, g) => (
            <div key={label + g} className="binder-section">
              <div className="binder-section-label">{label}</div>
              {groupTasks.map((t) => {
                const days = daysUntil(t.dueDate);
                return (
                  <div key={t.id} className="binder-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 6, padding: "10px 0" }}>
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-1 flex-1 min-w-0">
                        <div className="binder-row-title">{t.title}</div>
                        {!!t.recurrence && <Repeat size={11} color="#9C978C" style={{ marginTop: 2 }} />}
                      </div>
                      <div className="text-[13.5px] flex-shrink-0" style={{ color: days < 0 ? STATUS_COLOR.red : days <= 14 ? "#92400E" : "#78716C" }}>
                        {days < 0 ? `${Math.abs(days)}d overdue` : `in ${days}d`}
                      </div>
                    </div>
                    <div className="flex gap-2">
                      <RowButton icon={Pencil} label="Edit" onClick={() => onEdit(t)} />
                      <RowButton icon={CheckCircle2} label="Complete" color={STATUS_COLOR.green} onClick={() => onComplete(t)} />
                    </div>
                  </div>
                );
              })}
            </div>
          ))}
        </>
      )}

      {tab === "completed" && (
        <>
          {completed.length === 0 && <div className="binder-section binder-section-empty">No completed tasks yet.</div>}

          {completedGroups.map(({ label, tasks: groupTasks }, g) => (
            <div key={label + g} className="binder-section">
              <div className="binder-section-label">{label}</div>
              {groupTasks.map((t) => (
                <div key={t.id} className="binder-row" style={{ flexDirection: "column", alignItems: "stretch", gap: 6, padding: "10px 0" }}>
                  <div className="flex items-start gap-2.5">
                    <Check size={15} color={STATUS_COLOR.green} style={{ marginTop: 2 }} />
                    <div className="text-[15px] flex-1 min-w-0 line-through" style={{ color: "#78716C" }}>{t.title}</div>
                    {!!t.completedDate && (
                      <div className="text-[12.5px] flex-shrink-0" style={{ color: "#78716C" }}>
                        {new Date(`${t.completedDate}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
                      </div>
                    )}
                  </div>
                  <RowButton
                    icon={Undo2}
                    label={confirmingUndoId === t.id ? "Tap again to confirm" : "Mark as not done"}
                    color={confirmingUndoId === t.id ? STATUS_COLOR.red : undefined}
                    onClick={() => handleUndo(t)}
                  />
                </div>
              ))}
            </div>
          ))}
        </>
      )}

      {tab === "calendar" && (
        <div className="binder-section">
          <TaskCalendar tasks={tasks} systemById={systemById} onEditTask={onEdit} />
        </div>
      )}
    </div>
  );
}
