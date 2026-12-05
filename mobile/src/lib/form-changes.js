// Tells whether a form has been changed since it opened, so leaving it can ask
// "Continue without saving?" instead of silently throwing the changes away.
//
// A form's values are boiled down to one string (`formSnapshot`) when it opens
// and again on every render; they differ exactly when something was changed.
// Typing something and then typing it back counts as unchanged, which is what
// a person would expect.

// `values` is a flat object of everything the form holds (strings, numbers,
// booleans, arrays of photo links or of rows). Keys are listed in a fixed
// order by the caller, so the same values always give the same string.
export function formSnapshot(values) {
  return JSON.stringify(values);
}

export function formChanged(openedWith, now) {
  return openedWith !== now;
}

// A new system starts on a page that asks what type it is, then fills the usual
// life in from the type. Neither is the person typing anything into the form,
// so they only count once the life has been edited away from that usual value:
// picking a type and going straight back doesn't ask to confirm.
export function newSystemTypeValues({ lifeYears, usualLifeYears }) {
  const usual = usualLifeYears != null ? String(usualLifeYears) : "";
  const edited = lifeYears !== "" && lifeYears !== usual;
  return { sysCategory: null, sysLifeYears: edited ? lifeYears : null };
}
