import { useState } from "react";
import { ChevronLeft, Check, ChevronDown } from "lucide-react";
import { PRIMARY, commonSystemTasks, recurrenceLabel, RECURRENCE_OPTIONS, systemShortName, systemIcon } from "../lib/constants.js";
import { TODAY } from "../lib/forecast.js";
import SelectModal from "../components/SelectModal.jsx";

// Two steps: pick a system, then pick which of its common maintenance tasks
// to add (already-present ones are left out) and a start date — faster than
// typing each one in manually via "Add task manually".
export default function ImportTasksScreen({ systems, tasks, onBack, onImport }) {
  const [sys, setSys] = useState(null);
  const [selected, setSelected] = useState(() => new Set());
  const [startDate, setStartDate] = useState(() => TODAY.toISOString().slice(0, 10));
  const [importing, setImporting] = useState(false);
  // Per-task frequency overrides (title -> recurrence key); tasks not in here
  // keep their recommended frequency.
  const [recurrenceOverrides, setRecurrenceOverrides] = useState({});
  const [editingTitle, setEditingTitle] = useState(null);
  // Per-task start date overrides (title -> YYYY-MM-DD); tasks not in here
  // use the default start date above.
  const [dateOverrides, setDateOverrides] = useState({});

  function toggle(title) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(title)) next.delete(title);
      else next.add(title);
      return next;
    });
  }

  if (!sys) {
    return (
      <div>
        <button onClick={onBack} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
          <ChevronLeft size={16} /> Tasks
        </button>
        <div className="text-[19px] font-semibold text-stone-900 mb-1">Import tasks</div>
        <div className="text-[14.5px] text-stone-500 mb-4">Pick a system to see its common maintenance tasks.</div>
        <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
          {systems.map((s, i) => {
            const Icon = systemIcon(s);
            return (
              <button
                key={s.id}
                onClick={() => setSys(s)}
                className="w-full flex items-center gap-3 py-2.5 text-left"
                style={{ borderBottom: i < systems.length - 1 ? "1px solid #E7EEDB" : "none" }}
              >
                <div className="rounded-lg p-2 flex-shrink-0" style={{ background: "#F5F8F0" }}>
                  <Icon size={17} color="#5F5B50" />
                </div>
                <div className="text-[15.5px] text-stone-800 truncate">{systemShortName(s)}</div>
              </button>
            );
          })}
          {systems.length === 0 && <div className="py-3 text-[15px] text-stone-400">Add a system first.</div>}
        </div>
      </div>
    );
  }

  const existingTitles = new Set(tasks.filter((t) => t.systemId === sys.id).map((t) => t.title.toLowerCase()));
  const suggestions = commonSystemTasks(sys).filter((d) => !existingTitles.has(d.title.toLowerCase()));

  async function handleImport() {
    const defs = suggestions
      .filter((s) => selected.has(s.title))
      .map((s) => ({
        ...s,
        recurrence: recurrenceOverrides[s.title] || s.recurrence,
        startDate: dateOverrides[s.title] || startDate,
      }));
    if (defs.length === 0 || defs.some((d) => !d.startDate)) return;
    setImporting(true);
    try {
      await onImport(sys.id, defs);
      onBack();
    } finally {
      setImporting(false);
    }
  }

  return (
    <div>
      <button onClick={() => setSys(null)} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Back
      </button>
      <div className="text-[19px] font-semibold text-stone-900 mb-1">{systemShortName(sys)}</div>
      <div className="text-[14.5px] text-stone-500 mb-4">
        {suggestions.length > 0
          ? "Pick the ones you want tracked. Tap a frequency to change it; selected tasks get their own start date."
          : "Nothing new to suggest — you already have these, or we don't have suggestions for this type yet."}
      </div>

      {suggestions.length > 0 && (
        <>
          <div className="rounded-xl bg-white px-3 mb-4" style={{ border: "1px solid #E0E8D3" }}>
            {suggestions.map((def, i) => {
              const checked = selected.has(def.title);
              return (
                <div key={def.title} style={{ borderBottom: i < suggestions.length - 1 ? "1px solid #E7EEDB" : "none" }}>
                  <div className="w-full flex items-start justify-between py-2.5">
                    <button onClick={() => toggle(def.title)} className="flex items-start gap-2.5 flex-1 min-w-0 text-left">
                      <div
                        className="flex items-center justify-center rounded flex-shrink-0"
                        style={{ width: 20, height: 20, background: checked ? PRIMARY : "white", border: checked ? "none" : "1px solid #D8D5CB", marginTop: 1 }}
                      >
                        {checked && <Check size={14} color="white" />}
                      </div>
                      <div className="text-[15.5px] text-stone-800 flex-1 min-w-0">{def.title}</div>
                    </button>
                    <button onClick={() => setEditingTitle(def.title)} className="flex items-center gap-1 pl-2 flex-shrink-0">
                      <span className="text-[13px] text-stone-500">{recurrenceLabel(recurrenceOverrides[def.title] || def.recurrence)}</span>
                      <ChevronDown size={12} color="#78716c" />
                    </button>
                  </div>
                  {checked && (
                    <div className="pb-2.5">
                      <div className="text-[12.5px] text-stone-500 mb-1">Start date</div>
                      <input
                        type="date"
                        value={dateOverrides[def.title] || startDate}
                        onChange={(e) => setDateOverrides((prev) => ({ ...prev, [def.title]: e.target.value }))}
                        className="w-full px-3 py-2 rounded-lg text-[15.5px]"
                        style={{ border: "1px solid #E0E8D3" }}
                      />
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          <SelectModal
            visible={editingTitle !== null}
            title="Frequency"
            options={RECURRENCE_OPTIONS.map((r) => ({ value: r.key, label: r.label }))}
            selectedValue={
              editingTitle !== null
                ? recurrenceOverrides[editingTitle] || suggestions.find((d) => d.title === editingTitle)?.recurrence || ""
                : ""
            }
            onSelect={(value) => {
              setRecurrenceOverrides((prev) => ({ ...prev, [editingTitle]: value }));
              setEditingTitle(null);
            }}
            onClose={() => setEditingTitle(null)}
          />

          <div className="text-[12.5px] text-stone-500 mb-1">Default start date</div>
          <input
            type="date"
            value={startDate}
            onChange={(e) => {
              setStartDate(e.target.value);
              setDateOverrides({});
            }}
            className="w-full mb-3 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />

          <button
            onClick={handleImport}
            disabled={selected.size === 0 || !startDate || importing}
            className="w-full py-2.5 rounded-lg text-center text-white text-[15.5px] font-semibold mb-6"
            style={{ background: PRIMARY, opacity: selected.size === 0 || !startDate || importing ? 0.5 : 1 }}
          >
            {importing ? "Importing..." : `Import ${selected.size} task${selected.size === 1 ? "" : "s"}`}
          </button>
        </>
      )}
    </div>
  );
}
