// Rules for the "Complete task" form: which cost figures count for a DIY job
// versus a hired one, and what the form must have before it lets a task be
// completed. Pure functions with no React Native imports, so they can be
// tested anywhere.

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
