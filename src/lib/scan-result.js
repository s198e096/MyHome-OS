// The model number alone from a label scan. The scan reports the manufacturer
// and the model as separate values, but the model can still come back with
// the manufacturer's name in front ("LG LDFN454HT"); strip that so the Model
// field only ever holds the model number ("LDFN454HT").
//
// Only a brand followed by whitespace or a colon is removed, so a model that
// genuinely starts with the same letters ("LGS123", "LG-123") is left alone,
// and a model is never stripped down to nothing.

const escapeRegExp = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

export function scannedModelNumber(brand, model) {
  if (typeof model !== "string") return "";
  const trimmed = model.trim();
  if (!trimmed) return "";
  if (typeof brand === "string" && brand.trim()) {
    const withoutBrand = trimmed.replace(new RegExp(`^${escapeRegExp(brand.trim())}[\\s:]+`, "i"), "");
    if (withoutBrand) return withoutBrand;
  }
  return trimmed;
}

// "a", "a and b", "a, b and c".
export function joinWithAnd(items) {
  if (items.length <= 1) return items[0] || "";
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

// What the confirmation (and, when nothing landed, the error) under an
// auto-fill button says. Both are built from what a scan actually put into
// the form - never from what the scan merely returned - so the screen can't
// report a failure while a field was in fact filled in, or the reverse.

// `filled` names the fields a label scan filled in ("model number", ...).
// Returns null when it filled nothing. When the model number or the serial
// number wasn't found, `hint` says which, since the usual cause is that part
// of the label is on another photo.
export function labelFillSummary(filled, { foundModel = false, foundSerial = false } = {}) {
  if (filled.length === 0) return null;
  const message = `Filled in the ${joinWithAnd(filled)} from the label.`;
  const missing = [!foundModel && "model number", !foundSerial && "serial number"].filter(Boolean);
  const hint = missing.length > 0 ? `The ${joinWithAnd(missing)} wasn't visible. Add a photo of that part of the label and auto-fill again.` : "";
  return { message, hint };
}

// Same for the receipt / warranty-certificate scan. `warrantyCount` is how
// many warranties it added.
export function docsFillSummary({ purchaseDate, purchasePrice, warrantyCount }) {
  const filled = [];
  if (purchaseDate) filled.push("date installed");
  if (purchasePrice) filled.push("purchase price");
  if (warrantyCount > 0) filled.push(warrantyCount === 1 ? "warranty" : `${warrantyCount} warranties`);
  return filled.length === 0 ? null : `Filled in the ${joinWithAnd(filled)} from your documents.`;
}
