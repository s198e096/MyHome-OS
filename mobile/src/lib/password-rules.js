// What a new password has to contain. Used by sign-up and by the "Set a new
// password" screen, so both enforce - and show - exactly the same rules.
// Supabase itself only enforces a minimum length, so this is what makes a
// password like "aaaaaa" get rejected.
export const PASSWORD_RULES = [
  { key: "length", label: "At least 8 characters", test: (p) => p.length >= 8 },
  { key: "lower", label: "A lowercase letter", test: (p) => /[a-z]/.test(p) },
  { key: "upper", label: "An uppercase letter", test: (p) => /[A-Z]/.test(p) },
  { key: "numberOrSymbol", label: "A number or symbol", test: (p) => /[0-9]/.test(p) || /[^A-Za-z0-9\s]/.test(p) },
];

// Each rule with whether the password currently meets it, for the live checklist.
export function passwordRuleResults(password) {
  const value = typeof password === "string" ? password : "";
  return PASSWORD_RULES.map((rule) => ({ key: rule.key, label: rule.label, met: rule.test(value) }));
}

export function passwordIsStrong(password) {
  return passwordRuleResults(password).every((rule) => rule.met);
}
