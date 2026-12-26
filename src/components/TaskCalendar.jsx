import { useState } from "react";
import { ChevronLeft, ChevronRight, Repeat } from "lucide-react";
import { PRIMARY, STATUS_COLOR, systemShortName, recurrenceLabel } from "../lib/constants.js";
import { TODAY, CURRENT_YEAR, CURRENT_MONTH, daysUntil, futureOccurrences } from "../lib/forecast.js";

const WEEKDAY_LABELS = ["S", "M", "T", "W", "T", "F", "S"];

function toDateKey(year, month, day) {
  return `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}

// Month-grid calendar of open tasks by due date. A filled dot marks days with
// a task due (red if any of that day's tasks are overdue); clicking a day
// lists its tasks below the grid. A task that repeats also lands on every
// later date it repeats on (a hollow dot), so paging ahead shows it as
// recurring; the repeats are worked out here, not stored.
export default function TaskCalendar({ tasks, systemById, onEditTask }) {
  const [viewDate, setViewDate] = useState(() => new Date(CURRENT_YEAR, CURRENT_MONTH, 1));
  const [selectedDate, setSelectedDate] = useState(() => TODAY.toISOString().slice(0, 10));

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const todayKey = TODAY.toISOString().slice(0, 10);
  const awayFromToday = year !== CURRENT_YEAR || month !== CURRENT_MONTH || selectedDate !== todayKey;

  const firstWeekday = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const totalCells = Math.ceil((firstWeekday + daysInMonth) / 7) * 7;

  const firstDayKey = toDateKey(year, month, 1);
  const lastDayKey = toDateKey(year, month, daysInMonth);
  const tasksByDate = {};
  for (const t of tasks) {
    if (!t.dueDate) continue;
    (tasksByDate[t.dueDate] ||= []).push({ task: t, projected: false });
    if (t.recurrence) {
      for (const date of futureOccurrences(t.dueDate, t.recurrence, lastDayKey, firstDayKey)) {
        (tasksByDate[date] ||= []).push({ task: t, projected: true });
      }
    }
  }
  const hasRecurring = tasks.some((t) => t.dueDate && t.recurrence);

  function changeMonth(delta) {
    setViewDate(new Date(year, month + delta, 1));
    setSelectedDate(null);
  }

  function goToToday() {
    setViewDate(new Date(CURRENT_YEAR, CURRENT_MONTH, 1));
    setSelectedDate(todayKey);
  }

  const selectedTasks = selectedDate ? tasksByDate[selectedDate] || [] : [];

  return (
    <div>
      <div className="flex items-center mb-3">
        <div className="flex-1 text-[16.5px] font-semibold text-stone-900">
          {viewDate.toLocaleDateString("en-US", { month: "long", year: "numeric" })}
        </div>
        {awayFromToday && (
          <button onClick={goToToday} aria-label="Go to today" className="rounded-full px-2.5 py-1 mr-2" style={{ background: "#EAF1E3" }}>
            <span className="text-[13.5px] font-semibold" style={{ color: PRIMARY }}>Today</span>
          </button>
        )}
        <button onClick={() => changeMonth(-1)} className="p-1">
          <ChevronLeft size={18} color="#78716c" />
        </button>
        <button onClick={() => changeMonth(1)} className="p-1 ml-1">
          <ChevronRight size={18} color="#78716c" />
        </button>
      </div>

      <div className="flex mb-1">
        {WEEKDAY_LABELS.map((w, i) => (
          <div key={i} style={{ width: `${100 / 7}%` }} className="flex items-center justify-center">
            <span className="text-[12px] font-semibold text-stone-400">{w}</span>
          </div>
        ))}
      </div>

      <div className="flex flex-wrap mb-4">
        {Array.from({ length: totalCells }, (_, i) => {
          const dayNum = i - firstWeekday + 1;
          const inMonth = dayNum >= 1 && dayNum <= daysInMonth;
          const dateKey = inMonth ? toDateKey(year, month, dayNum) : null;
          const dayTasks = dateKey ? tasksByDate[dateKey] || [] : [];
          const isToday = dateKey === todayKey;
          const isSelected = !!dateKey && dateKey === selectedDate;
          const hasOverdue = dayTasks.some((e) => !e.projected && daysUntil(e.task.dueDate) < 0);
          const repeatsOnly = dayTasks.length > 0 && dayTasks.every((e) => e.projected);

          return (
            <button
              key={i}
              disabled={!inMonth}
              onClick={() => setSelectedDate(dateKey)}
              style={{ width: `${100 / 7}%`, aspectRatio: "1" }}
              className="flex items-center justify-center"
            >
              {inMonth && (
                <div
                  className="flex items-center justify-center rounded-full relative"
                  style={{ width: 30, height: 30, background: isSelected ? PRIMARY : isToday ? "#EAF1E3" : "transparent" }}
                >
                  <span
                    className="text-[15px]"
                    style={{ color: isSelected ? "white" : isToday ? PRIMARY : "#44403c", fontWeight: isSelected || isToday ? 700 : 400 }}
                  >
                    {dayNum}
                  </span>
                  {dayTasks.length > 0 && (
                    <div
                      style={{
                        position: "absolute",
                        bottom: 1,
                        width: repeatsOnly ? 5 : 4,
                        height: repeatsOnly ? 5 : 4,
                        borderRadius: 3,
                        ...(repeatsOnly
                          ? { border: `1px solid ${isSelected ? "white" : PRIMARY}`, background: "transparent" }
                          : { background: isSelected ? "white" : hasOverdue ? STATUS_COLOR.red : PRIMARY }),
                      }}
                    />
                  )}
                </div>
              )}
            </button>
          );
        })}
      </div>

      {hasRecurring && (
        <div className="flex items-center gap-4 mb-2 px-1">
          <div className="flex items-center gap-1.5">
            <div style={{ width: 6, height: 6, borderRadius: 3, background: PRIMARY }} />
            <span className="text-[12.5px] text-stone-500">Due</span>
          </div>
          <div className="flex items-center gap-1.5">
            <div style={{ width: 6, height: 6, borderRadius: 3, border: `1px solid ${PRIMARY}` }} />
            <span className="text-[12.5px] text-stone-500">Repeats</span>
          </div>
        </div>
      )}

      <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
        {!selectedDate && <div className="py-3 text-[15px] text-stone-400">Tap a day to see its tasks.</div>}
        {!!selectedDate && selectedTasks.length === 0 && (
          <div className="py-3 text-[15px] text-stone-400">
            No tasks due {new Date(`${selectedDate}T00:00:00`).toLocaleDateString("en-US", { month: "short", day: "numeric" })}.
          </div>
        )}
        {selectedTasks.map(({ task: t }, i) => {
          const sys = t.systemId ? systemById(t.systemId) : null;
          return (
            <button
              key={`${t.id}-${selectedDate}`}
              onClick={() => onEditTask(t)}
              className="w-full flex items-start justify-between py-2.5 text-left"
              style={{ borderBottom: i < selectedTasks.length - 1 ? "1px solid #E7EEDB" : "none" }}
            >
              <div className="flex-1 min-w-0">
                <div className="text-[15.5px] text-stone-800">{t.title}</div>
                <div className="text-[13px] text-stone-400">{sys ? systemShortName(sys) : "General"}</div>
              </div>
              {!!t.recurrence && (
                <div className="flex items-center gap-1 pl-2 flex-shrink-0">
                  <Repeat size={12} color={PRIMARY} />
                  <span className="text-[13px] font-semibold" style={{ color: PRIMARY }}>{recurrenceLabel(t.recurrence)}</span>
                </div>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}
