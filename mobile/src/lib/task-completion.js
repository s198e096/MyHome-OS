// Rules for the "Complete task" form: which cost figures count for a DIY job
// versus a hired one, and what the form must have before it lets a task be
// completed. Pure functions with no React Native imports, so they can be
// tested anywhere.

// The units time spent can be entered in.
export const TIME_UNITS = [
  { value: "minutes", label: "Minutes" },
  { value: "hours", label: "Hours" },
  { value: "days", label: "Days" },
];

// Converts a time-spent value in whatever unit was chosen into hours, since
// that's what's stored. Blank, non-numeric and zero/negative entries are "no
// time logged" (null).
export function toHours(value, unit) {
  const n = Number(value);
  if (!value || !Number.isFinite(n) || n <= 0) return null;
  if (unit === "minutes") return n / 60;
  if (unit === "days") return n * 24;
  return n;
}

// The reverse of toHours, for showing a saved value in an edit form: the text
// and unit to put back in the field. Under an hour reads as minutes, a whole
// number of days as days, anything else as hours.
export function fromHours(hours) {
  const n = Number(hours);
  if (!hours || !Number.isFinite(n) || n <= 0) return { value: "", unit: "hours" };
  const tidy = (x) => String(Math.round(x * 100) / 100);
  if (n < 1) return { value: tidy(n * 60), unit: "minutes" };
  if (n >= 24 && Number.isInteger(n / 24)) return { value: tidy(n / 24), unit: "days" };
  return { value: tidy(n), unit: "hours" };
}

// A typed money amount as a positive number, or 0 for anything else.
function amountOf(value) {
  const n = parseFloat(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

// What the job cost in total. Doing it yourself only has materials - a labor
// figure typed before switching to "I did it myself" is not part of the job.
export function completionCostTotal({ diy, partsCost, laborCost }) {
  return amountOf(partsCost) + (diy ? 0 : amountOf(laborCost));
}

// "" when the cost details are enough to log, else what's missing. Choosing
// "Yes, add cost" and then entering no amount would log a $0 expense, so an
// amount is required (the "No cost" choice is there for jobs that cost
// nothing).
export function costDetailsProblem({ diy, partsCost, laborCost }) {
  if (completionCostTotal({ diy, partsCost, laborCost }) > 0) return "";
  return diy
    ? 'Enter what the materials cost, or choose "No cost" above.'
    : 'Enter what you were charged, or choose "No cost" above.';
}
