// Pure scheduling rules for task reminders (no device APIs, so they can be
// tested on their own). notifications.js is the part that talks to the phone.

// When reminders go off by default, in the phone's local time. Users can pick
// another hour on the Account screen.
export const DEFAULT_REMINDER_HOUR = 8;

// A second, earlier reminder: "Task due in 7 days". (Home's "Upcoming tasks"
// list is a separate thing - everything due this month - and says so on screen.)
export const HEADS_UP_DAYS = 7;

// iOS only keeps the 64 soonest pending local notifications and silently drops
// the rest, so plan fewer than that. The soonest ones are the ones that matter;
// the rest get scheduled on a later app open, once they are closer.
export const MAX_SCHEDULED_REMINDERS = 60;

export function reminderHourLabel(hour) {
  const h12 = hour % 12 === 0 ? 12 : hour % 12;
  return `${h12}:00 ${hour < 12 ? "AM" : "PM"}`;
}

// 5:00 AM through 9:00 PM.
export const REMINDER_HOUR_OPTIONS = Array.from({ length: 17 }, (_, i) => 5 + i).map((hour) => ({
  value: hour,
  label: reminderHourLabel(hour),
}));

// Anything stored that isn't a whole hour of the day falls back to the default.
export function validReminderHour(value) {
  // Number(null) and Number("") are 0, which would silently mean midnight.
  if (value === null || value === undefined || (typeof value === "string" && value.trim() === "")) return DEFAULT_REMINDER_HOUR;
  const hour = Number(value);
  return Number.isInteger(hour) && hour >= 0 && hour <= 23 ? hour : DEFAULT_REMINDER_HOUR;
}

// Which notifications should exist right now for these tasks: for each open
// task with a due date, one on the due date and one HEADS_UP_DAYS before it
// (each only if that moment is still ahead), soonest first, capped.
export function planReminders(tasks, hour, now = new Date()) {
  const planned = [];
  for (const t of tasks) {
    if (t.completed || !t.dueDate) continue;
    const dueAt = new Date(`${t.dueDate}T00:00:00`);
    if (Number.isNaN(dueAt.getTime())) continue;
    dueAt.setHours(hour, 0, 0, 0);

    const headsUpAt = new Date(dueAt);
    headsUpAt.setDate(headsUpAt.getDate() - HEADS_UP_DAYS);

    if (headsUpAt > now) {
      planned.push({ at: headsUpAt, kind: "heads-up", title: `Task due in ${HEADS_UP_DAYS} days`, body: t.title, taskId: t.id });
    }
    if (dueAt > now) {
      planned.push({ at: dueAt, kind: "due", title: "Task due today", body: t.title, taskId: t.id });
    }
  }
  planned.sort((a, b) => a.at - b.at);
  return planned.slice(0, MAX_SCHEDULED_REMINDERS);
}
