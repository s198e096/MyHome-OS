import { useState } from "react";
import { Plus, Check, Repeat, Pencil, CheckCircle2, Undo2 } from "lucide-react";
import { PRIMARY, STATUS_COLOR, systemShortName } from "../lib/constants.js";
import { daysUntil } from "../lib/forecast.js";
import SelectModal from "../components/SelectModal.jsx";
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
      <span className="text-[11.5px] font-semibold" style={{ color: color || "#5F5B50" }}>{label}</span>
    </button>
  );
}

export default function TasksScreen({ tasks, completed, systemById, onRemoveCompleted, onComplete, onEdit, onAddManual, onImportTasks }) {
  const [tab, setTab] = useState("open");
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
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="text-[17px] font-semibold text-stone-900">Tasks</div>
        <button onClick={() => setAddMenuOpen(true)} className="rounded-full p-1.5" style={{ background: PRIMARY }}>
          <Plus size={16} color="white" />
        </button>
      </div>

      <SelectModal
        visible={addMenuOpen}
        title="Add task"
        options={ADD_OPTIONS}
        selectedValue={null}
        onSelect={handleAddOption}
        onClose={() => setAddMenuOpen(false)}
      />

      <div className="flex bg-white rounded-xl p-1 mb-4" style={{ border: "1px solid #E0E8D3" }}>
        {TABS.map((t) => (
          <button
            key={t.key}
            onClick={() => setTab(t.key)}
            className="flex-1 text-center py-2 rounded-lg"
            style={{ background: tab === t.key ? PRIMARY : "transparent" }}
          >
            <span className="text-[13px] font-semibold" style={{ color: tab === t.key ? "white" : "#78716c" }}>{t.label}</span>
          </button>
        ))}
      </div>

      {tab === "open" && (
        <>
          {tasks.length === 0 && (
            <div className="rounded-xl bg-white px-3 py-3 mb-4 text-[13px] text-stone-400" style={{ border: "1px solid #E0E8D3" }}>
              No open tasks.
            </div>
          )}

          {openGroups.map(({ label, tasks: groupTasks }, g) => (
            <div key={label + g} className="mb-4">
              <div className="text-[12px] font-semibold text-stone-500 mb-1">{label}</div>
              <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
                {groupTasks.map((t, i) => {
                  const days = daysUntil(t.dueDate);
                  return (
                    <div key={t.id} className="py-2.5" style={{ borderBottom: i < groupTasks.length - 1 ? "1px solid #E7EEDB" : "none" }}>
                      <div className="flex items-start justify-between mb-1.5 gap-2">
                        <div className="flex items-start gap-1 flex-1 min-w-0">
                          <div className="text-[13.5px] text-stone-800 flex-1 min-w-0">{t.title}</div>
                          {!!t.recurrence && <Repeat size={11} color="#9C978C" style={{ marginTop: 2 }} />}
                        </div>
                        <div className="text-[12px] flex-shrink-0" style={{ color: days < 0 ? STATUS_COLOR.red : days <= 14 ? STATUS_COLOR.yellow : "#9C978C" }}>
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
            </div>
          ))}
        </>
      )}

      {tab === "completed" && (
        <>
          {completed.length === 0 && (
            <div className="rounded-xl bg-white px-3 py-3 mb-4 text-[13px] text-stone-400" style={{ border: "1px solid #E0E8D3" }}>
              No completed tasks yet.
            </div>
          )}

          {completedGroups.map(({ label, tasks: groupTasks }, g) => (
            <div key={label + g} className="mb-4">
              <div className="text-[12px] font-semibold text-stone-500 mb-1">{label}</div>
              <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
                {groupTasks.map((t, i) => (
                  <div key={t.id} className="py-2.5" style={{ borderBottom: i < groupTasks.length - 1 ? "1px solid #E7EEDB" : "none" }}>
                    <div className="flex items-start gap-2.5 mb-1.5">
                      <Check size={15} color={STATUS_COLOR.green} style={{ marginTop: 2 }} />
                      <div className="text-[13px] text-stone-400 flex-1 min-w-0 line-through">{t.title}</div>
                      {!!t.completedDate && (
                        <div className="text-[11px] text-stone-400 flex-shrink-0">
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
            </div>
          ))}
        </>
      )}

      {tab === "calendar" && <TaskCalendar tasks={tasks} systemById={systemById} onEditTask={onEdit} />}
    </div>
  );
}
