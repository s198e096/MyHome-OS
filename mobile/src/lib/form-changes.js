// Tells whether a form has been changed since it opened, so leaving it can ask
// "Continue without saving?" instead of silently throwing the changes away.
//
// A form's values are boiled down to one string (`formSnapshot`) when it opens
// and again on every render; they differ exactly when something was changed.
// Typing something and then typing it back counts as unchanged, which is what
// a person would expect.
import { APPLIANCE_NAMES } from "./constants.js";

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
//
// An appliance also gets its Brand field pre-filled with the name picked on
// that same page (e.g. "Oven") - the same non-change, unless it is then
// edited to something else. Collapsed to "" (rather than left as the picked
// name) so it reads the same as the blank value the field started at before
// any type was picked - otherwise comparing the two would itself look like a
// change, depending on how far into picking a type the snapshot was taken.
export function newSystemTypeValues({ lifeYears, usualLifeYears, brand }) {
  const usual = usualLifeYears != null ? String(usualLifeYears) : "";
  const edited = lifeYears !== "" && lifeYears !== usual;
  const sysBrand = APPLIANCE_NAMES.includes(brand) ? "" : brand;
  return { sysCategory: null, sysLifeYears: edited ? lifeYears : null, sysBrand };
}
