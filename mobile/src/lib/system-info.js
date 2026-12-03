// Details the system form requires but onboarding's quick-add leaves empty.
// Warranty, serial number, photo and filter size are optional, so they are
// never flagged as missing.
const blank = (v) => v == null || (typeof v === "string" && !v.trim());

const REQUIRED_FIELDS = [
  { label: "Brand", key: "brand" },
  { label: "Model number", key: "model" },
  { label: "Location", key: "location" },
  { label: "Date installed", key: "purchaseDate" },
  { label: "Purchase price", key: "purchasePrice" },
  { label: "Expected life", key: "expectedLifeYears" },
  { label: "Replacement cost", key: "replacementCost" },
];

export function missingSystemInfo(sys) {
  return REQUIRED_FIELDS.filter((f) => blank(sys[f.key])).map((f) => f.label);
}

// True only when every required field is still blank — most systems will
// always be missing a few optional details, so "completely unfilled" is a
// more useful threshold for nudging the user than "missing anything at all".
export function isSystemEmpty(sys) {
  return missingSystemInfo(sys).length === REQUIRED_FIELDS.length;
}

// What a NEW system needs before the Add System form will save it: the type is
// already chosen on the page before, so this is about being able to tell it
// apart from nothing at all. An appliance shares one type with every other
// appliance, so it needs its name (Oven, Microwave); any other type needs at
// least one detail - brand, model, serial, location, a date, a price, a
// warranty or a photo - rather than being saved completely empty. Returns the
// message to show, or "" when it's fine. (Expected life is left out: it is
// pre-filled from the type, so it says nothing about what the user entered.)
export function newSystemProblem({ category, brand, model, serial, location, purchaseDate, purchasePrice, replacementCost, warrantyCount = 0, photoCount = 0 }) {
  if (category === "appliance" && blank(brand)) return "Enter the appliance's name, e.g. Oven or Microwave.";
  const hasDetail =
    [brand, model, serial, location, purchaseDate, purchasePrice, replacementCost].some((v) => !blank(v)) ||
    warrantyCount > 0 ||
    photoCount > 0;
  return hasDetail ? "" : "Add at least one detail before saving - a brand, model number, serial number, location or a photo.";
}
