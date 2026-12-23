// Whether a system is still under warranty, judged from every warranty date it
// has (its individual warranty rows plus the one-line summary kept on the
// system itself). Dates are "YYYY-MM-DD", so plain string comparison orders
// them correctly.
//
//   none    - no warranty was ever entered. Nothing to show a status for: this
//             must never read as "Expired", which would claim a warranty that
//             lapsed when there never was one.
//   active  - the latest expiry is today or later.
//   expired - the latest expiry has passed.
export function warrantyState(sys, warranties = [], todayKey) {
  const dates = [sys?.warrantyExpiration, ...warranties.map((w) => w.expirationDate)].filter(Boolean);
  if (dates.length === 0) return { status: "none", date: null };
  const latest = dates.reduce((max, d) => (d > max ? d : max));
  return { status: latest >= todayKey ? "active" : "expired", date: latest };
}
