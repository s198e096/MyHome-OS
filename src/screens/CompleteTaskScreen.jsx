import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { PRIMARY, STATUS_COLOR, STATUS_BG, systemName } from "../lib/constants.js";
import { TODAY, money } from "../lib/forecast.js";
import { checkExpense } from "../lib/expense-check.js";
import { toHours, completionCostTotal, costDetailsProblem, TIME_UNITS } from "../lib/task-completion.js";
import { formSnapshot, formChanged } from "../lib/form-changes.js";
import { useLeaveGuard } from "../lib/use-leave-guard.jsx";
import PhotoPicker from "../components/PhotoPicker.jsx";

const fieldStyle = { border: "1px solid #E0E8D3" };

function ChoiceButton({ label, active, onClick, disabled }) {
  return (
    <button
      onClick={onClick}
      disabled={disabled}
      className="flex-1 py-2.5 rounded-lg text-center text-[15px] font-semibold"
      style={{ background: active ? PRIMARY : "white", border: `1px solid ${active ? PRIMARY : "#E0E8D3"}`, color: active ? "white" : "#5F5B50" }}
    >
      {label}
    </button>
  );
}

function Warning({ check }) {
  if (!check) return null;
  const color = check.level === "blocked" || check.level === "extreme" ? STATUS_COLOR.red : STATUS_COLOR.yellow;
  const bg = check.level === "blocked" || check.level === "extreme" ? STATUS_BG.red : STATUS_BG.yellow;
  return (
    <div className="rounded-lg px-3 py-2 mb-2 text-[13.5px]" style={{ background: bg, color }}>
      {check.message}
    </div>
  );
}

function TimeSpentField({ label = "Time spent (optional)", hint, value, onChange, unit, onChangeUnit }) {
  return (
    <div className="mb-3">
      <div className="text-[12.5px] text-stone-500 mb-1">{label}</div>
      <div className="flex gap-2">
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="0"
          inputMode="decimal"
          className="flex-1 min-w-0 px-3 py-2 rounded-lg text-[15.5px]"
          style={fieldStyle}
        />
        <select value={unit} onChange={(e) => onChangeUnit(e.target.value)} className="px-2 py-2 rounded-lg text-[15.5px]" style={fieldStyle}>
          {TIME_UNITS.map((u) => (
            <option key={u.value} value={u.value}>{u.label}</option>
          ))}
        </select>
      </div>
      {hint && <div className="text-[12.5px] text-stone-400 mt-1">{hint}</div>}
    </div>
  );
}

// Reached from the "Complete" action on a task — asks when it was done and
// whether it cost anything. A job done yourself logs materials, time spent and
// where the parts came from; a hired one logs labor, parts, the time the work
// took and who did it. Either way a cost needs an amount, and a task that
// cost nothing can still be completed - but with nothing logged the button
// says so ("Complete without details"). All before actually marking the task
// done.
export default function CompleteTaskScreen({ task, sys, onBack, onComplete }) {
  const [completedDate, setCompletedDate] = useState(TODAY.toISOString().slice(0, 10));
  const [hasCost, setHasCost] = useState(null);
  const [diy, setDiy] = useState(null);
  const [partsCost, setPartsCost] = useState("");
  const [laborCost, setLaborCost] = useState("");
  const [timeSpent, setTimeSpent] = useState("");
  const [timeUnit, setTimeUnit] = useState("hours");
  const [vendor, setVendor] = useState("");
  const [receiptPhotoUrl, setReceiptPhotoUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  const currentSnapshot = formSnapshot({ completedDate, hasCost, diy, partsCost, laborCost, timeSpent, timeUnit, vendor, receiptPhotoUrl });
  const [openedSnapshot] = useState(currentSnapshot);
  const { guard, dialog } = useLeaveGuard(formChanged(openedSnapshot, currentSnapshot));

  function chooseHasCost(value) {
    setHasCost(value);
    setError("");
  }
  // Doing it yourself and hiring someone ask for different things, and the
  // vendor box means a different thing in each - so switching clears what
  // only made sense for the other choice, rather than carrying it over.
  function chooseDiy(value) {
    if (value !== diy) {
      setLaborCost("");
      setVendor("");
    }
    setDiy(value);
    setError("");
  }
  function changeCost(setter) {
    return (value) => {
      setter(value);
      setError("");
    };
  }

  const costTotal = completionCostTotal({ diy, partsCost, laborCost });
  const noCostTimeHours = toHours(timeSpent, timeUnit);
  const costCheck =
    hasCost && diy !== null
      ? checkExpense({
          amount: costTotal,
          category: "Maintenance",
          systemName: sys ? systemName(sys) : null,
          replacementCost: sys?.replacementCost,
          label: `${diy ? "Materials" : "Parts and labor"} totaling ${money(costTotal)}`,
        })
      : null;

  async function finish(cost) {
    setSaving(true);
    setError("");
    try {
      await onComplete(cost, completedDate);
    } catch (err) {
      setError(err?.message ? `Couldn't complete the task. ${err.message}` : "Couldn't complete the task. Try again.");
    } finally {
      setSaving(false);
    }
  }

  return (
    <div>
      <button onClick={guard(onBack)} disabled={saving} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Tasks
      </button>

      <div className="text-[19px] font-semibold text-stone-900 mb-1">Complete task</div>
      <div className="text-[14.5px] text-stone-500 mb-4">
        {task.title}{sys ? ` · ${systemName(sys)}` : ""}
      </div>

      <div className="text-[12.5px] text-stone-500 mb-1">Date completed</div>
      <input
        type="date"
        value={completedDate}
        onChange={(e) => setCompletedDate(e.target.value)}
        className="w-full mb-3 px-3 py-2 rounded-lg text-[15.5px]"
        style={fieldStyle}
      />

      <div className="text-[15px] font-semibold text-stone-800 mb-2">Did this cost anything?</div>
      <div className="flex gap-2 mb-4">
        <ChoiceButton label="No cost" active={hasCost === false} onClick={() => chooseHasCost(false)} disabled={saving} />
        <ChoiceButton label="Yes, add cost" active={hasCost === true} onClick={() => chooseHasCost(true)} disabled={saving} />
      </div>

      {hasCost === false && (
        <>
          <TimeSpentField
            hint={noCostTimeHours ? undefined : "Nothing logged yet. Add how long it took to keep a useful history, or complete it without details."}
            value={timeSpent}
            onChange={changeCost(setTimeSpent)}
            unit={timeUnit}
            onChangeUnit={setTimeUnit}
          />

          {error && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</div>}

          <button
            onClick={() => finish(noCostTimeHours ? { diy: true, timeSpentHours: noCostTimeHours, partsCost: null, laborCost: null, vendor: null } : null)}
            disabled={saving}
            className="w-full py-2.5 rounded-lg text-center text-white text-[15.5px] font-semibold mb-6"
            style={{ background: PRIMARY, opacity: saving ? 0.6 : 1 }}
          >
            {saving ? "Saving..." : noCostTimeHours ? "Complete task" : "Complete without details"}
          </button>
        </>
      )}

      {hasCost === true && (
        <>
          <div className="text-[15px] font-semibold text-stone-800 mb-2">Did you do it yourself, or hire someone?</div>
          <div className="flex gap-2 mb-4">
            <ChoiceButton label="I did it myself" active={diy === true} onClick={() => chooseDiy(true)} disabled={saving} />
            <ChoiceButton label="I hired someone" active={diy === false} onClick={() => chooseDiy(false)} disabled={saving} />
          </div>

          {diy !== null && (
            <>
              {diy ? (
                <div className="mb-2">
                  <div className="text-[12.5px] text-stone-500 mb-1">Materials cost</div>
                  <input value={partsCost} onChange={(e) => changeCost(setPartsCost)(e.target.value)} placeholder="0" inputMode="decimal" className="w-full px-3 py-2 rounded-lg text-[15.5px]" style={fieldStyle} />
                </div>
              ) : (
                <div className="flex gap-2 mb-2">
                  <div className="flex-1">
                    <div className="text-[12.5px] text-stone-500 mb-1">Labor cost</div>
                    <input value={laborCost} onChange={(e) => changeCost(setLaborCost)(e.target.value)} placeholder="0" inputMode="decimal" className="w-full px-3 py-2 rounded-lg text-[15.5px]" style={fieldStyle} />
                  </div>
                  <div className="flex-1">
                    <div className="text-[12.5px] text-stone-500 mb-1">Parts cost (optional)</div>
                    <input value={partsCost} onChange={(e) => changeCost(setPartsCost)(e.target.value)} placeholder="0" inputMode="decimal" className="w-full px-3 py-2 rounded-lg text-[15.5px]" style={fieldStyle} />
                  </div>
                </div>
              )}

              <Warning check={costCheck} />

              <TimeSpentField
                label={diy ? "Time spent (optional)" : "Time the job took (optional)"}
                value={timeSpent}
                onChange={setTimeSpent}
                unit={timeUnit}
                onChangeUnit={setTimeUnit}
              />

              <div className="mb-3">
                <div className="text-[12.5px] text-stone-500 mb-1">{diy ? "Parts vendor (optional)" : "Vendor name (optional)"}</div>
                <input
                  value={vendor}
                  onChange={(e) => setVendor(e.target.value)}
                  placeholder={diy ? "e.g. Home Depot" : "e.g. ABC Plumbing"}
                  className="w-full px-3 py-2 rounded-lg text-[15.5px]"
                  style={fieldStyle}
                />
              </div>

              <div className="mb-3">
                <div className="text-[12.5px] text-stone-500 mb-1">Receipt / invoice photo (optional)</div>
                <PhotoPicker photoUrl={receiptPhotoUrl} onChange={setReceiptPhotoUrl} />
                <div className="text-[12.5px] text-stone-400 mt-1">
                  Filed under Documents → Maintenance Invoices{sys ? ` for ${systemName(sys)}` : ""}.
                </div>
              </div>

              {error && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</div>}

              <button
                onClick={() => {
                  const problem = costDetailsProblem({ diy, partsCost, laborCost });
                  if (problem) return setError(problem);
                  if (costCheck?.level === "blocked") return setError(costCheck.message);
                  setError("");
                  finish({ partsCost, laborCost: diy ? "" : laborCost, diy, timeSpentHours: toHours(timeSpent, timeUnit), vendor, receiptPhotoUrl });
                }}
                disabled={saving}
                className="w-full py-2.5 rounded-lg text-center text-white text-[15.5px] font-semibold mb-6"
                style={{ background: PRIMARY, opacity: saving ? 0.6 : 1 }}
              >
                {saving ? "Saving..." : costCheck && costCheck.level !== "blocked" ? "Complete anyway" : "Complete task"}
              </button>
            </>
          )}
        </>
      )}

      {dialog}
    </div>
  );
}
