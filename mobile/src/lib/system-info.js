// Details the system form requires but onboarding's quick-add leaves empty.
// Warranty, serial number, photo and filter size are optional, so they are
// never flagged as missing.
import { systemFields } from "./system-fields.js";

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

// The ones that apply to this system: a roof or a fence has no brand or model
// number to be missing (see system-fields.js), so it is never told it lacks one.
function applicableFields(sys) {
  const fields = systemFields(sys.category, sys.systemType);
  return REQUIRED_FIELDS.filter((f) => {
    if (f.key === "location") return fields.location;
    if (f.key === "brand" || f.key === "model") return fields[f.key] !== null && !fields[f.key].optional;
    return true;
  });
}

export function missingSystemInfo(sys) {
  return applicableFields(sys).filter((f) => blank(sys[f.key])).map((f) => f.label);
}

// True only when every required field is still blank — most systems will
// always be missing a few optional details, so "completely unfilled" is a
// more useful threshold for nudging the user than "missing anything at all".
export function isSystemEmpty(sys) {
  return missingSystemInfo(sys).length === applicableFields(sys).length;
}

// What a NEW system needs before the Add System form will save it: the type is
// already chosen on the page before, so this is about being able to tell it
// apart from nothing at all. An appliance shares one type with every other
// appliance, so it needs its name (Oven, Microwave); any other type needs at
// least one detail - brand, model, serial, location, a date, a price, a
// warranty or a photo - rather than being saved completely empty. Returns the
// message to show, or "" when it's fine. (Expected life is left out: it is
// pre-filled from the type, so it says nothing about what the user entered.)
export function newSystemProblem({
  category, brand, model, serial, systemType, condition, size, location, purchaseDate, purchasePrice, replacementCost,
  warrantyCount = 0, photoCount = 0,
}) {
  if (category === "appliance" && blank(brand)) return "Enter the appliance's name, e.g. Oven or Microwave.";
  const fields = systemFields(category, systemType);
  // A type picked on the page before (HVAC, a water heater) says nothing about
  // what was typed here; only a material/type dropdown on this form counts.
  const enteredType = fields.typeField ? systemType : "";
  const hasDetail =
    [brand, model, serial, enteredType, condition, size, location, purchaseDate, purchasePrice, replacementCost].some((v) => !blank(v)) ||
    warrantyCount > 0 ||
    photoCount > 0;
  if (hasDetail) return "";
  // Say which details this type has - a roof has no model number to suggest.
  const options = [
    fields.brand && (fields.brand.label === "Brand" ? "a brand" : fields.brand.label.replace(" (optional)", "").toLowerCase()),
    fields.model && "model number",
    fields.serial && "serial number",
    fields.typeField && "what it is made of or its type",
    fields.condition && "its condition",
    fields.size && fields.size.label.toLowerCase(),
    fields.location && "location",
    "a photo",
  ].filter(Boolean);
  return `Add at least one detail before saving - ${options.slice(0, -1).join(", ")} or ${options[options.length - 1]}.`;
}
