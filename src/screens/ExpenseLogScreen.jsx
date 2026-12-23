import { useState } from "react";
import { ChevronLeft, X } from "lucide-react";
import { systemName, systemShortName } from "../lib/constants.js";
import { CURRENT_YEAR, money, yearOf, groupExpensesByYear } from "../lib/forecast.js";
import { fmtDate, fmtMonthDay } from "../lib/reports/format.js";
import LedgerRow from "../components/LedgerRow.jsx";

// "Oct 5" for this year's expenses, "Oct 5, 2025" for older ones (dates can
// be backdated, so the year matters once an entry isn't from this year).
const dateLabel = (date) => (yearOf(date) === CURRENT_YEAR ? fmtMonthDay(date) : fmtDate(date));

// Reached by tapping the "Expense log" row on the Costs tab, or a slice of
// one of its pie charts — the full list lives on its own page so the Costs
// tab itself stays focused on the outlook and charts rather than a long
// scroll of every expense. Expenses from more than one year are split into a
// section per year. A chart slice narrows the list to that system (and
// year); the filter shows as a clearable chip up top.
export default function ExpenseLogScreen({ expenses, systemById, filterSystemId, filterYear, onBack, onEdit }) {
  const [clearedFilter, setClearedFilter] = useState(false);
  const activeSystemId = clearedFilter ? null : filterSystemId;
  const activeYear = clearedFilter ? null : filterYear;
  const hasFilter = !!activeSystemId || activeYear != null;

  const filtered = expenses.filter((e) => {
    if (activeSystemId) {
      const key = e.systemId || "general";
      if (key !== activeSystemId) return false;
    }
    if (activeYear != null && yearOf(e.date) !== activeYear) return false;
    return true;
  });
  const groups = groupExpensesByYear(filtered);
  const byYear = groups.length > 1;
  const filterLabel = [
    activeSystemId === "general" ? "General" : activeSystemId ? systemShortName(systemById(activeSystemId)) : null,
    activeYear != null ? String(activeYear) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1 mb-3 text-[13px] text-stone-500">
        <ChevronLeft size={16} /> Costs
      </button>
      <div className="text-[17px] font-semibold text-stone-900 mb-3">Expense log</div>

      {hasFilter && (
        <button
          onClick={() => setClearedFilter(true)}
          className="flex items-center gap-1.5 rounded-full px-3 py-1.5 mb-3"
          style={{ background: "white", border: "1px solid #E0E8D3" }}
        >
          <span className="text-[12.5px] font-semibold text-stone-700">{filterLabel}</span>
          <X size={13} color="#78716c" />
        </button>
      )}

      {filtered.length === 0 && (
        <div className="rounded-xl bg-white px-3 mb-6 py-3 text-[13px] text-stone-400" style={{ border: "1px solid #E0E8D3" }}>
          {expenses.length === 0 ? "No expenses logged yet." : "No expenses match this filter."}
        </div>
      )}
      {groups.map((group, i) => (
        <div key={group.year ?? "undated"} className={i === groups.length - 1 ? "mb-6" : "mb-4"}>
          {byYear && (
            <div className="flex items-baseline justify-between mb-1.5 px-1">
              <span className="text-[14px] font-semibold text-stone-800">{group.year ?? "No date"}</span>
              <span className="text-[11.5px] text-stone-400">
                {money(group.total)} · {group.entries.length} entr{group.entries.length === 1 ? "y" : "ies"}
              </span>
            </div>
          )}
          <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
            {group.entries.map((e) => {
              const sys = systemById(e.systemId);
              const when = byYear ? fmtMonthDay(e.date) : dateLabel(e.date);
              return (
                <LedgerRow
                  key={e.id}
                  label={e.note}
                  sub={`${e.category}${sys ? " · " + systemName(sys) : ""} · ${when}${e.vendor ? " · " + e.vendor : ""}`}
                  value={money(e.amount)}
                  onClick={() => onEdit(e)}
                />
              );
            })}
          </div>
        </div>
      ))}
    </div>
  );
}
