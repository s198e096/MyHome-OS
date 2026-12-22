import { useState } from "react";
import { Plus, ChevronRight, ChevronDown, Info, X } from "lucide-react";
import { PRIMARY, systemShortName } from "../lib/constants.js";
import { CURRENT_YEAR, ALL_YEARS, money, yearOf, expenseYears, resolveExpenseYear, expensesBySystemForYear, timeSpentBySystemForYear } from "../lib/forecast.js";
import SelectModal from "../components/SelectModal.jsx";

// Validated 8-slot categorical palette — passes adjacent-pair colorblind-
// safety checks in this fixed order, which is exactly what a pie chart's
// touching slices need. A 9th system folds into "Other" rather than
// generating a new hue.
const CATEGORICAL = ["#2a78d6", "#eb6834", "#1baf7a", "#eda100", "#e87ba4", "#008300", "#4a3aa7", "#e34948"];
const OTHER_COLOR = "#9C978C";

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function arcPath(cx, cy, r, startAngle, endAngle) {
  const start = polarToCartesian(cx, cy, r, endAngle);
  const end = polarToCartesian(cx, cy, r, startAngle);
  const largeArc = endAngle - startAngle <= 180 ? 0 : 1;
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function toSlices(rows, labelFor) {
  const top = rows.slice(0, 8);
  const rest = rows.slice(8);
  const slices = top.map((r, i) => ({ key: r.key, label: labelFor(r.key), value: r.value, color: CATEGORICAL[i] }));
  if (rest.length) {
    slices.push({ key: null, label: "Other", value: rest.reduce((s, r) => s + r.value, 0), color: OTHER_COLOR });
  }
  return slices;
}

// Pie + legend — a single series needs no legend box per se, but this is a
// categorical (per-system) breakdown, so identity can't be color-alone:
// every slice gets a direct label and value in the legend list. Clicking a
// slice (or its legend row) drills into that system's expenses.
function PieChart({ rows, labelFor, formatValue, emptyText, onSlicePress }) {
  const [selectedKey, setSelectedKey] = useState(null);

  if (rows.length === 0) {
    return <div className="py-2 text-[12.5px] text-stone-400">{emptyText}</div>;
  }
  const slices = toSlices(rows, labelFor);
  const total = slices.reduce((s, sl) => s + sl.value, 0);
  const size = 120;
  const r = size / 2;
  const baseR = r * 0.9;
  const selectedR = r * 0.98;
  const cumulativeSums = slices.reduce((sums, s) => [...sums, (sums[sums.length - 1] || 0) + s.value], []);
  const arcs = slices.map((s, i) => {
    const prevSum = i === 0 ? 0 : cumulativeSums[i - 1];
    const startAngle = (prevSum / total) * 360;
    const endAngle = (cumulativeSums[i] / total) * 360;
    return { ...s, startAngle, endAngle };
  });

  function handlePress(key) {
    if (key == null) return;
    setSelectedKey(key);
    onSlicePress(key);
  }

  return (
    <div className="flex items-center gap-4">
      <div style={{ width: size, height: size, position: "relative", flexShrink: 0 }}>
        <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
          {arcs.length === 1 ? (
            <circle
              cx={r}
              cy={r}
              r={baseR}
              fill={arcs[0].color}
              stroke={arcs[0].key === selectedKey ? "white" : "none"}
              strokeWidth={arcs[0].key === selectedKey ? 1.5 : 0}
              onClick={arcs[0].key != null ? () => handlePress(arcs[0].key) : undefined}
              style={{ cursor: arcs[0].key != null ? "pointer" : "default" }}
            />
          ) : (
            arcs.map((a, i) => {
              const selected = a.key != null && a.key === selectedKey;
              return (
                <path
                  key={i}
                  d={arcPath(r, r, selected ? selectedR : baseR, a.startAngle, a.endAngle)}
                  fill={a.color}
                  stroke={selected ? "white" : "none"}
                  strokeWidth={selected ? 1.5 : 0}
                  onClick={a.key != null ? () => handlePress(a.key) : undefined}
                  style={{ cursor: a.key != null ? "pointer" : "default" }}
                />
              );
            })
          )}
          <circle cx={r} cy={r} r={r * 0.58} fill="white" />
        </svg>
        {/* Donut hole doubles as the total — ties the headline number directly
            to the chart it summarizes. */}
        <div
          style={{ position: "absolute", top: 0, left: 0, width: size, height: size, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}
        >
          <div className="text-[9.5px] font-semibold text-stone-400" style={{ letterSpacing: 0.5 }}>TOTAL</div>
          <div className="text-[13.5px] font-bold text-stone-900 truncate" style={{ maxWidth: size * 0.62 }}>{formatValue(total)}</div>
        </div>
      </div>
      <div className="flex-1 min-w-0">
        {slices.map((s, i) => {
          const selected = s.key != null && s.key === selectedKey;
          const Row = s.key != null ? "button" : "div";
          return (
            <Row
              key={i}
              onClick={s.key != null ? () => handlePress(s.key) : undefined}
              className="w-full flex items-center gap-1.5 mb-1.5 px-1.5 py-0.5 rounded-md text-left"
              style={{ background: selected ? `${s.color}26` : "transparent", marginLeft: -6, marginRight: -6 }}
            >
              <div style={{ width: 10, height: 10, borderRadius: 2, background: s.color, flexShrink: 0 }} />
              <span className="text-[11.5px] text-stone-700 flex-1 min-w-0 truncate" style={{ fontWeight: selected ? 700 : 400 }}>
                {s.label}
              </span>
              <span className="text-[11.5px] font-semibold text-stone-800 flex-shrink-0">{formatValue(s.value)}</span>
              {s.key != null && <ChevronRight size={12} color="#B8B4A8" className="flex-shrink-0" />}
            </Row>
          );
        })}
      </div>
    </div>
  );
}

// One of the two years blended into the "Next 12 months" estimate: an
// everyday-spending base, plus any big system replacements due that year.
function YearBlock({ label, weight, baseLabel, data }) {
  const bigTotal = data.replacements.reduce((s, r) => s + r.cost, 0);
  return (
    <div className="rounded-lg mb-2 p-2.5" style={{ background: "#F5F8F0" }}>
      <div className="flex items-center justify-between mb-1">
        <span className="text-[12px] font-semibold text-stone-700">{label}</span>
        <span className="text-[11px] text-stone-400">{weight} weight</span>
      </div>
      <div className="text-[12px] text-stone-600">{baseLabel}: {money(Math.round(data.base))}</div>
      {data.replacements.length > 0 && (
        <div className="text-[12px] text-stone-600">
          + {money(bigTotal)} replacing {data.replacements.map((r) => r.name).join(", ")}
        </div>
      )}
      <div className="text-[13px] font-semibold text-stone-900 mt-1">= {money(Math.round(data.amount))}</div>
    </div>
  );
}

// One row of the 5-year window the monthly reserve is averaged across.
function ReserveYearRow({ data, isFirst }) {
  return (
    <div className="flex items-center justify-between py-1.5" style={{ borderTop: isFirst ? "none" : "1px solid #E7EEDB" }}>
      <div className="flex-1 min-w-0 pr-2">
        <div className="text-[12px] text-stone-700">{data.year}{isFirst ? " (this year)" : ""}</div>
        {data.replacements.length > 0 && (
          <div className="text-[10.5px] text-stone-400 truncate">Replacing {data.replacements.map((r) => r.name).join(", ")}</div>
        )}
      </div>
      <div className="text-[12.5px] font-semibold text-stone-800 flex-shrink-0">{money(Math.round(data.amount))}</div>
    </div>
  );
}

function ExplainModal({ title, onClose, children }) {
  return (
    <div className="fixed inset-0 flex items-center justify-center px-7" style={{ background: "rgba(22,36,15,0.35)", zIndex: 50 }} onClick={onClose}>
      <div className="bg-white rounded-2xl p-4 w-full" style={{ maxWidth: 340 }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center justify-between mb-2">
          <div className="text-[15px] font-semibold text-stone-900">{title}</div>
          <button onClick={onClose} aria-label="Close">
            <X size={18} color="#78716c" />
          </button>
        </div>
        {children}
        <button onClick={onClose} className="w-full py-2.5 rounded-lg text-center text-white text-[13px] font-semibold mt-1" style={{ background: PRIMARY }}>
          Got it
        </button>
      </div>
    </div>
  );
}

export default function CostsScreen({
  expenses,
  systemById,
  spentThisYear,
  next12mo,
  next12moBreakdown,
  monthlyReserve,
  monthlyReserveBreakdown,
  onAdd,
  onViewLog,
}) {
  const years = expenseYears(expenses);
  // null until the user explicitly picks a year - `effectiveYear` below fills
  // in the default for as long as that's true, derived at render time so the
  // first expense a person logs shows up straight away.
  const [selectedYear, setSelectedYear] = useState(null);
  const [yearDropdownOpen, setYearDropdownOpen] = useState(false);
  const [next12moExplainOpen, setNext12moExplainOpen] = useState(false);
  const [reserveExplainOpen, setReserveExplainOpen] = useState(false);

  const effectiveYear = resolveExpenseYear(selectedYear, years);
  const isAllYears = effectiveYear === ALL_YEARS;

  const labelFor = (key) => (key === "general" ? "General" : systemShortName(systemById(key)));
  const expenseRows = effectiveYear != null ? expensesBySystemForYear(expenses, effectiveYear) : [];
  const timeRows = effectiveYear != null ? timeSpentBySystemForYear(expenses, effectiveYear) : [];
  const onSlicePress = (systemKey) => onViewLog({ systemId: systemKey, year: isAllYears ? "" : effectiveYear });
  const yearFilteredExpenses = isAllYears ? expenses : expenses.filter((e) => yearOf(e.date) === effectiveYear);

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="text-[17px] font-semibold text-stone-900">Costs</div>
        <button onClick={onAdd} className="rounded-full p-1.5" style={{ background: PRIMARY }}>
          <Plus size={16} color="white" />
        </button>
      </div>

      <div className="text-[12px] font-semibold text-stone-500 mb-1">Financial outlook</div>
      <div className="flex gap-2 mb-2">
        <button onClick={() => onViewLog({ year: CURRENT_YEAR })} className="flex-1 rounded-xl bg-white p-3 text-left" style={{ border: "1px solid #E0E8D3" }}>
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-stone-400">Spent this year</span>
            <ChevronRight size={11} color="#B8B4A8" />
          </div>
          <div className="text-[18px] font-semibold text-stone-900">{money(spentThisYear)}</div>
        </button>
        <button onClick={() => setNext12moExplainOpen(true)} className="flex-1 rounded-xl bg-white p-3 text-left" style={{ border: "1px solid #E0E8D3" }}>
          <div className="flex items-center gap-1">
            <span className="text-[11px] text-stone-400">Next 12 months</span>
            <Info size={11} color="#B8B4A8" />
          </div>
          <div className="text-[18px] font-semibold text-stone-900">{money(Math.round(next12mo))}</div>
        </button>
      </div>
      <button onClick={() => setReserveExplainOpen(true)} className="w-full rounded-xl bg-white p-3 mb-4 text-left" style={{ border: "1px solid #E0E8D3" }}>
        <div className="flex items-center gap-1">
          <span className="text-[11px] text-stone-400">Recommended monthly reserve</span>
          <Info size={11} color="#B8B4A8" />
        </div>
        <div className="text-[18px] font-semibold text-stone-900">{money(monthlyReserve)}/mo</div>
      </button>

      {effectiveYear != null ? (
        <>
          <button
            onClick={() => setYearDropdownOpen(true)}
            className="flex items-center justify-between px-3 py-2 rounded-lg mb-3"
            style={{ border: "1px solid #E0E8D3", background: "white", minWidth: 100 }}
          >
            <span className="text-[13.5px] font-semibold text-stone-800 mr-2">{isAllYears ? "All years" : effectiveYear}</span>
            <ChevronDown size={14} color="#78716c" />
          </button>
          <SelectModal
            visible={yearDropdownOpen}
            title="Choose a year"
            options={[{ value: ALL_YEARS, label: "All years" }, ...years.map((y) => ({ value: y, label: String(y) }))]}
            selectedValue={effectiveYear}
            onSelect={(value) => {
              setSelectedYear(value);
              setYearDropdownOpen(false);
            }}
            onClose={() => setYearDropdownOpen(false)}
          />

          <div className="text-[12px] font-semibold text-stone-500 mb-1">Expenses by system</div>
          <div className="rounded-xl bg-white p-3 mb-4" style={{ border: "1px solid #E0E8D3" }}>
            <PieChart
              rows={expenseRows}
              labelFor={labelFor}
              formatValue={money}
              emptyText={isAllYears ? "No expenses logged yet." : "No expenses logged for this year."}
              onSlicePress={onSlicePress}
            />
          </div>

          <div className="text-[12px] font-semibold text-stone-500 mb-1">Time spent on maintenance by system</div>
          <div className="rounded-xl bg-white p-3 mb-4" style={{ border: "1px solid #E0E8D3" }}>
            <PieChart
              rows={timeRows}
              labelFor={labelFor}
              formatValue={(h) => `${h % 1 === 0 ? h : h.toFixed(1)}h`}
              emptyText={isAllYears ? "No DIY time logged yet." : "No DIY time logged for this year."}
              onSlicePress={onSlicePress}
            />
          </div>
        </>
      ) : (
        <div className="text-[12.5px] text-stone-400 mb-4">Add an expense to see yearly breakdowns.</div>
      )}

      <button
        onClick={() => onViewLog(effectiveYear != null && !isAllYears ? { year: effectiveYear } : null)}
        className="w-full rounded-xl bg-white p-3 mb-6 flex items-center justify-between text-left"
        style={{ border: "1px solid #E0E8D3" }}
      >
        <div>
          <div className="text-[13.5px] font-semibold text-stone-900">Expense log</div>
          <div className="text-[11.5px] text-stone-400">
            {yearFilteredExpenses.length} entr{yearFilteredExpenses.length === 1 ? "y" : "ies"}
            {isAllYears || effectiveYear == null ? "" : ` in ${effectiveYear}`}
          </div>
        </div>
        <ChevronRight size={16} color="#B8B4A8" />
      </button>

      {next12moExplainOpen && (
        <ExplainModal title="Next 12 months" onClose={() => setNext12moExplainOpen(false)}>
          <div className="text-[12.5px] text-stone-600 mb-3">
            {money(Math.round(next12mo))} blends this year&apos;s pace with next year&apos;s typical spending — weighted toward
            next year since it&apos;s a full 12 months, while this year only has what&apos;s left of it.
          </div>
          {!!next12moBreakdown?.thisYear && (
            <YearBlock label={`${next12moBreakdown.thisYear.year} (this year)`} weight="40%" baseLabel="Spent so far" data={next12moBreakdown.thisYear} />
          )}
          {!!next12moBreakdown?.nextYear && (
            <YearBlock label={`${next12moBreakdown.nextYear.year}`} weight="60%" baseLabel="Typical year" data={next12moBreakdown.nextYear} />
          )}
        </ExplainModal>
      )}

      {reserveExplainOpen && (
        <ExplainModal title="Monthly reserve" onClose={() => setReserveExplainOpen(false)}>
          {!!monthlyReserveBreakdown?.years?.length && (
            <>
              <div className="text-[12.5px] text-stone-600 mb-3">
                {money(monthlyReserve)}/mo covers your typical spending plus any upcoming system replacements, spread
                evenly across the next {monthlyReserveBreakdown.years.length} years ({monthlyReserveBreakdown.years[0].year}
                –{monthlyReserveBreakdown.years[monthlyReserveBreakdown.years.length - 1].year}) instead of landing as one
                big hit the year a system actually needs replacing.
              </div>
              <div className="rounded-lg mb-3 px-2.5" style={{ background: "#F5F8F0" }}>
                {monthlyReserveBreakdown.years.map((y, i) => (
                  <ReserveYearRow key={y.year} data={y} isFirst={i === 0} />
                ))}
              </div>
              <div className="text-[11.5px] text-stone-400 mb-3">
                {money(Math.round(monthlyReserveBreakdown.totalAmount))} total ÷ {monthlyReserveBreakdown.months} months
                = {money(monthlyReserve)}/mo
              </div>
            </>
          )}
        </ExplainModal>
      )}
    </div>
  );
}
