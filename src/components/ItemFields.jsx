import { useState } from "react";
import { Sparkles, Calculator, Plus, X, ChevronDown } from "lucide-react";
import { PRIMARY, ACCENT_YELLOW, STATUS_COLOR, CATEGORY_META, ROOMS, FILTER_OPTIONS, RECURRENCE_OPTIONS, recurrenceLabel } from "../lib/constants.js";
import { systemFields, CONDITION_OPTIONS, conditionLabel } from "../lib/system-fields.js";
import { HVAC_TYPES } from "../lib/system-types.js";
import { scannedModelNumber, labelFillSummary } from "../lib/scan-result.js";
import { manufactureDateToInstalled } from "../lib/manufacture-date.js";
import { scanSystemLabel } from "../lib/db.js";
import PhotoPicker from "./PhotoPicker.jsx";
import MultiPhotoPicker from "./MultiPhotoPicker.jsx";
import SelectModal from "./SelectModal.jsx";
import SystemConfigPicker from "./SystemConfigPicker.jsx";

// Tiles that only open a sub-picker (see SystemTypePicker) never get saved as
// a real category, so editing an existing system shouldn't offer them.
const GROUP_ONLY_CATEGORIES = new Set([
  "hvac", "structure", "roof", "roof_ventilation", "plumbing", "electrical", "garage", "garden", "security", "fire_safety",
]);

const WARRANTY_TYPES = ["General", "Parts", "Labor", "Replacement"];

function formatMonthYear(dateStr) {
  return new Date(`${dateStr}T00:00:00`).toLocaleDateString("en-US", { month: "short", year: "numeric" });
}

// The single systems.warranty_expiration column (used elsewhere in the app as
// a one-line "is this still covered" summary) is derived from whichever of
// this system's warranty entries expires latest.
function latestExpiration(list) {
  const dates = list.map((w) => w.expirationDate).filter(Boolean);
  return dates.length ? dates.reduce((max, d) => (d > max ? d : max)) : "";
}

function monthsBetween(purchaseDate, expirationDate) {
  if (!purchaseDate || !expirationDate) return null;
  const p = new Date(`${purchaseDate}T00:00:00`);
  const e = new Date(`${expirationDate}T00:00:00`);
  return (e.getFullYear() - p.getFullYear()) * 12 + (e.getMonth() - p.getMonth());
}

function monthsToUnit(months) {
  if (!months || months <= 0) return { value: "", unit: "years" };
  return months % 12 === 0 ? { value: String(months / 12), unit: "years" } : { value: String(months), unit: "months" };
}

// Warranty length is entered as a duration (years or months) rather than an
// exact date — the expiration is derived from purchaseDate + duration, since
// that's how warranties are actually specified ("5-year parts warranty"), not
// as a calendar date.
function computeExpiration(purchaseDate, durationValue, durationUnit) {
  const n = parseFloat(durationValue);
  if (!purchaseDate || !durationValue || Number.isNaN(n) || n <= 0) return "";
  const months = Math.round(durationUnit === "years" ? n * 12 : n);
  const d = new Date(`${purchaseDate}T00:00:00`);
  d.setMonth(d.getMonth() + months);
  const p = (x) => String(x).padStart(2, "0");
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// Reconstructs a duration (value+unit) for a persisted warranty row that only
// carries an absolute expirationDate, so the UI can always show a duration
// input instead of a raw date.
export function initWarrantyRow(w, purchaseDate) {
  const { value, unit } = monthsToUnit(monthsBetween(purchaseDate, w.expirationDate));
  return { id: w.id, type: w.type, expirationDate: w.expirationDate || "", estimated: w.estimated, durationValue: value, durationUnit: unit };
}

export default function ItemFields({
  kind, systems, isEdit,
  title, setTitle,
  dueDate, setDueDate,
  notes, setNotes,
  recurrence, setRecurrence,
  amount, setAmount,
  category, setCategory,
  systemId, setSystemId,
  docType, setDocType,
  photoUrl, setPhotoUrl,
  sysPhotoUrls, setSysPhotoUrls,
  sysBrand, setSysBrand,
  sysModel, setSysModel,
  sysSerial, setSysSerial,
  sysCategory, setSysCategory,
  sysSystemType, setSysSystemType,
  sysCondition, setSysCondition,
  sysSize, setSysSize,
  sysLocation, setSysLocation,
  sysPurchaseDate, setSysPurchaseDate,
  sysPurchasePrice, setSysPurchasePrice,
  sysLifeYears, setSysLifeYears,
  sysReplacementCost, setSysReplacementCost,
  sysWarranty, setSysWarranty,
  sysWarrantyRegistered, setSysWarrantyRegistered,
  warrantyList, setWarrantyList,
  sysFilterSize, setSysFilterSize,
  sysManualUrl, setSysManualUrl,
}) {
  const [scanning, setScanning] = useState(false);
  const [scanError, setScanError] = useState("");
  const [scanNote, setScanNote] = useState(null);
  const [conditionDropdownOpen, setConditionDropdownOpen] = useState(false);
  const [typeFieldDropdownOpen, setTypeFieldDropdownOpen] = useState(false);
  const [recurrenceDropdownOpen, setRecurrenceDropdownOpen] = useState(false);
  const [warrantyTypeDropdownIndex, setWarrantyTypeDropdownIndex] = useState(null);
  const [warrantyBlockedMessage, setWarrantyBlockedMessage] = useState("");

  const fields = kind === "system" ? systemFields(sysCategory, sysSystemType) : null;
  // A field a type doesn't have still shows if the system already holds a
  // value in it (typed before, or a name given elsewhere), so it can be read
  // and cleared rather than silently kept out of sight.
  const showBrand = kind === "system" && (fields.brand !== null || !!sysBrand?.trim());
  const brandField = fields?.brand || { label: "Name", placeholder: "e.g. Back fence" };
  const showModel = kind === "system" && (fields.model !== null || !!sysModel?.trim());
  const modelField = fields?.model || systemFields("").model;
  const showSerial = kind === "system" && (fields.serial !== null || !!sysSerial?.trim());
  const serialField = fields?.serial || systemFields("").serial;

  function addWarrantyRow() {
    if (!sysPurchaseDate) {
      setWarrantyBlockedMessage("Add the date installed above before adding a warranty — the expiration is calculated from it.");
      return;
    }
    setWarrantyBlockedMessage("");
    setWarrantyList((ws) => [...ws, { type: "General", durationValue: "", durationUnit: "years", expirationDate: "" }]);
  }

  function updateWarrantyRow(index, patch) {
    setWarrantyList((ws) => {
      const next = ws.map((row, i) => {
        if (i !== index) return row;
        const merged = { ...row, ...patch };
        return { ...merged, expirationDate: computeExpiration(sysPurchaseDate, merged.durationValue, merged.durationUnit) };
      });
      setSysWarranty(latestExpiration(next));
      return next;
    });
  }

  function removeWarrantyRow(index) {
    setWarrantyList((ws) => {
      const next = ws.filter((_, i) => i !== index);
      setSysWarranty(latestExpiration(next));
      return next;
    });
  }

  async function handleScan() {
    setScanning(true);
    setScanError("");
    setScanNote(null);
    setSysManualUrl("");
    try {
      const result = await scanSystemLabel(sysPhotoUrls);
      const filled = [];
      if (result.brand) {
        setSysBrand(result.brand);
        filled.push("brand");
      }
      if (result.model) {
        setSysModel(scannedModelNumber(result.brand, result.model));
        filled.push("model number");
      }
      if (result.serialNumber) {
        setSysSerial(result.serialNumber);
        filled.push("serial number");
      }
      if (result.category) setSysCategory(result.category);
      if (result.manufactureDate) {
        const installed = manufactureDateToInstalled(result.manufactureDate);
        if (installed) {
          setSysPurchaseDate(installed);
          filled.push("install date");
        }
      }
      if (result.manualUrl) setSysManualUrl(result.manualUrl);

      const summary = labelFillSummary(filled, { foundModel: !!result.model, foundSerial: !!result.serialNumber });
      if (summary) setScanNote(summary);
      else setScanError("Couldn't read the label clearly. Try a closer, well-lit photo, or fill it in manually.");
    } catch {
      setScanError("AI scan failed. You can fill in the fields manually.");
    } finally {
      setScanning(false);
    }
  }

  return (
    <>
      {(kind === "task" || kind === "doc" || kind === "furniture") && (
        <>
          <div className="text-[12.5px] text-stone-500 mb-1">
            {kind === "task" ? "Task Name" : kind === "furniture" ? "Furniture name" : "Document label"}
          </div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={
              kind === "task" ? "e.g. Replace air filter" :
              kind === "furniture" ? "e.g. Sofa, Dining table" :
              "e.g. Water heater receipt"
            }
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
        </>
      )}

      {kind === "task" && (
        <>
          <div className="text-[12.5px] text-stone-500 mb-1">Start date</div>
          <input
            type="date"
            value={dueDate}
            onChange={(e) => setDueDate(e.target.value)}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
          <div className="text-[12.5px] text-stone-500 mb-1">Repeat</div>
          <button
            type="button"
            onClick={() => setRecurrenceDropdownOpen(true)}
            className="w-full mb-2 flex items-center justify-between px-3 py-2 rounded-lg text-[15.5px] text-left"
            style={{ border: "1px solid #E0E8D3" }}
          >
            <span>{recurrenceLabel(recurrence) || "Does not repeat"}</span>
            <ChevronDown size={14} color="#78716c" />
          </button>
          <SelectModal
            visible={recurrenceDropdownOpen}
            title="Repeat"
            options={[{ value: "", label: "Does not repeat" }, ...RECURRENCE_OPTIONS.map((r) => ({ value: r.key, label: r.label }))]}
            selectedValue={recurrence || ""}
            onSelect={(value) => {
              setRecurrence(value);
              setRecurrenceDropdownOpen(false);
            }}
            onClose={() => setRecurrenceDropdownOpen(false)}
          />
          <div className="text-[12.5px] text-stone-500 mb-1">Notes (optional)</div>
          <textarea
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Add any extra details about this task..."
            rows={4}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3", minHeight: 90, resize: "vertical" }}
          />
        </>
      )}

      {kind === "expense" && (
        <>
          <div className="text-[12.5px] text-stone-500 mb-1">Amount</div>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="120"
            inputMode="decimal"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
          <div className="text-[12.5px] text-stone-500 mb-1">Note</div>
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="e.g. Gutter cleaning"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
          <div className="text-[12.5px] text-stone-500 mb-1">Category</div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          >
            <option>Maintenance</option>
            <option>Repair</option>
            <option>Replacement</option>
            <option>Inspection</option>
          </select>
        </>
      )}

      {kind === "doc" && (
        <>
          <select
            value={docType}
            onChange={(e) => setDocType(e.target.value)}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          >
            <option>Receipt</option>
            <option>Warranty</option>
            <option>Invoice</option>
            <option>Manual</option>
          </select>

          <PhotoPicker photoUrl={photoUrl} onChange={setPhotoUrl} />
        </>
      )}

      {(kind === "task" || kind === "expense" || kind === "doc") && (
        <>
          <div className="text-[12.5px] text-stone-500 mb-1">System</div>
          <select
            value={systemId}
            onChange={(e) => setSystemId(e.target.value)}
            className="w-full mb-3 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          >
            <option value="">General (no system)</option>
            {systems.map((s) => (
              <option key={s.id} value={s.id}>{s.brand} {s.model}</option>
            ))}
          </select>
        </>
      )}

      {kind === "system" && (
        <>
          {isEdit && (
            <select
              value={sysCategory}
              onChange={(e) => {
                setSysCategory(e.target.value);
                setSysSystemType("");
              }}
              className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
              style={{ border: "1px solid #E0E8D3" }}
            >
              {Object.entries(CATEGORY_META)
                .filter(([key]) => !GROUP_ONLY_CATEGORIES.has(key) || key === sysCategory)
                .map(([key, meta]) => (
                  <option key={key} value={key}>{meta.label}</option>
                ))}
            </select>
          )}

          {fields.photo !== false && (
            <>
              <MultiPhotoPicker
                photoUrls={sysPhotoUrls}
                onChange={setSysPhotoUrls}
                max={typeof fields.photo === "string" ? 1 : undefined}
                label={typeof fields.photo === "string" ? fields.photo : "Label photos"}
              />

              {sysPhotoUrls.length > 0 && fields.photo === undefined && (
                <button
                  type="button"
                  onClick={handleScan}
                  disabled={scanning}
                  className="w-full mb-3 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[14.5px] font-semibold"
                  style={{ background: ACCENT_YELLOW, color: PRIMARY, opacity: scanning ? 0.6 : 1 }}
                >
                  <Sparkles size={15} />
                  {scanning ? "Reading label..." : "Auto-fill with AI"}
                </button>
              )}
              {scanNote && (
                <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.green }}>
                  {scanNote.message}
                  {scanNote.hint && <div className="mt-0.5">{scanNote.hint}</div>}
                </div>
              )}
              {scanError && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{scanError}</div>}
              {sysManualUrl && (
                <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.green }}>
                  Found the owner's manual — it'll be attached to this system's Documents when you save.
                </div>
              )}
            </>
          )}

          {showBrand && (
            <>
              <div className="text-[12.5px] text-stone-500 mb-1">{brandField.label}</div>
              <input
                value={sysBrand}
                onChange={(e) => setSysBrand(e.target.value)}
                placeholder={brandField.placeholder}
                className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
                style={{ border: "1px solid #E0E8D3" }}
              />
            </>
          )}
          {showModel && (
            <>
              <div className="text-[12.5px] text-stone-500 mb-1">{modelField.label}</div>
              <input
                value={sysModel}
                onChange={(e) => setSysModel(e.target.value)}
                placeholder={modelField.placeholder}
                className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
                style={{ border: "1px solid #E0E8D3" }}
              />
            </>
          )}
          {showSerial && (
            <>
              <div className="text-[12.5px] text-stone-500 mb-1">{serialField.label}</div>
              <input
                value={sysSerial}
                onChange={(e) => setSysSerial(e.target.value)}
                placeholder={serialField.placeholder}
                className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
                style={{ border: "1px solid #E0E8D3" }}
              />
            </>
          )}

          {/* For HVAC, once a configuration is picked it's shown read-only
              rather than as an editable picker - an indoor/outdoor pair
              created together on mobile shares one type, and re-picking here
              could put a pair out of sync. Picking happens via the same
              config+guide picker as water heater/generator/solar/EV charger,
              just inline instead of a separate pre-form step. */}
          {(sysCategory === "hvac_indoor" || sysCategory === "hvac_outdoor") && !!HVAC_TYPES[sysSystemType] ? (
            <div className="rounded-xl bg-white p-3 mb-2" style={{ border: "1px solid #E0E8D3" }}>
              <div className="text-[12.5px] text-stone-500 mb-0.5">HVAC type</div>
              <div className="text-[15.5px] font-semibold text-stone-800">{HVAC_TYPES[sysSystemType].label}</div>
            </div>
          ) : fields.typeField ? (
            <>
              <div className="text-[12.5px] text-stone-500 mb-1">{fields.typeField.label}</div>
              <button
                type="button"
                onClick={() => setTypeFieldDropdownOpen(true)}
                className="w-full mb-2 flex items-center justify-between px-3 py-2.5 rounded-lg text-left"
                style={{ border: "1px solid #E0E8D3" }}
              >
                <span className="text-[15.5px]" style={{ color: sysSystemType ? "#1C1917" : "#9C978C" }}>
                  {fields.typeField.options.find((o) => o.key === sysSystemType)?.label || "Select type"}
                </span>
                <ChevronDown size={14} color="#78716c" />
              </button>
              <SelectModal
                visible={typeFieldDropdownOpen}
                title={fields.typeField.label}
                options={fields.typeField.options.map((o) => ({ value: o.key, label: o.label }))}
                selectedValue={sysSystemType}
                onSelect={(value) => {
                  setSysSystemType(value);
                  setTypeFieldDropdownOpen(false);
                }}
                onClose={() => setTypeFieldDropdownOpen(false)}
              />
            </>
          ) : (
            <SystemConfigPicker category={sysCategory} type={sysSystemType} onPick={setSysSystemType} />
          )}

          {fields.condition && (
            <>
              <div className="text-[12.5px] text-stone-500 mb-1">Condition</div>
              <button
                type="button"
                onClick={() => setConditionDropdownOpen(true)}
                className="w-full mb-2 flex items-center justify-between px-3 py-2.5 rounded-lg text-left"
                style={{ border: "1px solid #E0E8D3" }}
              >
                <span className="text-[15.5px]" style={{ color: sysCondition ? "#1C1917" : "#9C978C" }}>
                  {conditionLabel(sysCondition) || "Select condition"}
                </span>
                <ChevronDown size={14} color="#78716c" />
              </button>
              <SelectModal
                visible={conditionDropdownOpen}
                title="Condition"
                options={CONDITION_OPTIONS.map((o) => ({ value: o.key, label: o.label }))}
                selectedValue={sysCondition}
                onSelect={(value) => {
                  setSysCondition(value);
                  setConditionDropdownOpen(false);
                }}
                onClose={() => setConditionDropdownOpen(false)}
              />
            </>
          )}

          {fields.size && (
            <>
              <div className="text-[12.5px] text-stone-500 mb-1">{fields.size.label}</div>
              <input
                value={sysSize}
                onChange={(e) => setSysSize(e.target.value)}
                placeholder={fields.size.placeholder}
                className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
                style={{ border: "1px solid #E0E8D3" }}
              />
            </>
          )}

          {sysCategory === "hvac_indoor" && (
            <div className="rounded-xl bg-white p-3 mb-2" style={{ border: "1px solid #E0E8D3" }}>
              <div className="text-[15px] font-semibold text-stone-800 mb-2">Filter size</div>
              <div className="flex flex-wrap gap-2 mb-2">
                {FILTER_OPTIONS.map((f) => {
                  const selected = sysFilterSize === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setSysFilterSize(f.key)}
                      className="rounded-full px-3 py-1.5 text-[14.5px] font-semibold"
                      style={{
                        background: selected ? PRIMARY : "white",
                        color: selected ? "white" : "#5F5B50",
                        border: selected ? "none" : "1px solid #D8D5CB",
                      }}
                    >
                      {f.label}
                    </button>
                  );
                })}
              </div>
              {sysFilterSize && (
                <div className="rounded-lg px-3 py-2 text-[13.5px] flex items-start gap-2" style={{ background: "#EAF1F8", color: "#3B5169" }}>
                  <Calculator size={15} className="flex-shrink-0 mt-0.5" />
                  <span>
                    Filter reminder set automatically: every {FILTER_OPTIONS.find((f) => f.key === sysFilterSize)?.days} days, based on filter size — not a fixed guess.
                  </span>
                </div>
              )}
            </div>
          )}

          {fields.location && (
            <>
              <div className="text-[12.5px] text-stone-500 mb-1">Location</div>
              <input
                value={sysLocation}
                onChange={(e) => setSysLocation(e.target.value)}
                placeholder="e.g. Attic, Garage, Kitchen"
                className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
                style={{ border: "1px solid #E0E8D3" }}
              />
            </>
          )}

          <div className="text-[12.5px] text-stone-500 mb-1">Purchase date</div>
          <input
            type="date"
            value={sysPurchaseDate}
            onChange={(e) => setSysPurchaseDate(e.target.value)}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />

          <div className="text-[12.5px] text-stone-500 mb-1">Purchase price</div>
          <input
            value={sysPurchasePrice}
            onChange={(e) => setSysPurchasePrice(e.target.value)}
            placeholder="450"
            inputMode="decimal"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
          <div className="text-[12.5px] text-stone-500 mb-1">Expected life (years)</div>
          <input
            value={sysLifeYears}
            onChange={(e) => setSysLifeYears(e.target.value)}
            placeholder="15"
            inputMode="numeric"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
          <div className="text-[12.5px] text-stone-500 mb-1">Estimated replacement cost</div>
          <input
            value={sysReplacementCost}
            onChange={(e) => setSysReplacementCost(e.target.value)}
            placeholder="3,500"
            inputMode="decimal"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />

          <div className="mb-2">
            <div className="text-[12.5px] text-stone-500 mb-1">Warranty (optional)</div>
            {warrantyList.length === 0 && <div className="text-[13.5px] text-stone-400 mb-2">Nothing added yet.</div>}
            {warrantyList.map((w, i) => (
              <div key={i} className="rounded-lg p-2 mb-2" style={{ border: "1px solid #E0E8D3" }}>
                <div className="flex items-center justify-between gap-2 mb-2">
                  <button
                    type="button"
                    onClick={() => setWarrantyTypeDropdownIndex(i)}
                    className="flex-1 min-w-0 flex items-center justify-between px-3 py-2 rounded-lg text-left"
                    style={{ border: "1px solid #E0E8D3" }}
                  >
                    <span className="text-[15px] text-stone-800">{w.type || "Select type"}</span>
                    <ChevronDown size={14} color="#78716c" />
                  </button>
                  <button
                    type="button"
                    onClick={() => removeWarrantyRow(i)}
                    className="flex-shrink-0"
                    aria-label="Remove warranty"
                  >
                    <X size={16} color="#B8B4A8" />
                  </button>
                </div>
                <div className="flex items-center gap-2 mb-1.5">
                  <input
                    value={w.durationValue}
                    onChange={(e) => updateWarrantyRow(i, { durationValue: e.target.value })}
                    placeholder="Length"
                    inputMode="decimal"
                    className="px-3 py-2 rounded-lg text-[15px]"
                    style={{ border: "1px solid #E0E8D3", width: 72 }}
                  />
                  <div className="flex gap-1.5">
                    {["years", "months"].map((u) => {
                      const selected = (w.durationUnit || "years") === u;
                      return (
                        <button
                          key={u}
                          type="button"
                          onClick={() => updateWarrantyRow(i, { durationUnit: u })}
                          className="rounded-full px-2.5 py-1.5"
                          style={{ background: selected ? PRIMARY : "white", border: selected ? "none" : "1px solid #D8D5CB" }}
                        >
                          <span className="text-[13px] font-semibold" style={{ color: selected ? "white" : "#5F5B50" }}>
                            {u === "years" ? "Years" : "Months"}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="text-[13.5px]" style={{ color: w.expirationDate ? "#5F5B50" : "#9C978C" }}>
                  {w.expirationDate
                    ? `Expires ${formatMonthYear(w.expirationDate)}`
                    : sysPurchaseDate
                      ? "Enter a length to calculate the expiration"
                      : "Add the date installed above to calculate the expiration"}
                </div>
              </div>
            ))}
            <button type="button" onClick={addWarrantyRow} className="flex items-center gap-1">
              <Plus size={13} color={PRIMARY} />
              <span className="text-[13.5px] font-semibold" style={{ color: PRIMARY }}>Add warranty</span>
            </button>
            {!!warrantyBlockedMessage && <div className="text-[13.5px] mt-1.5" style={{ color: STATUS_COLOR.red }}>{warrantyBlockedMessage}</div>}

            <div className="mt-3 pt-3" style={{ borderTop: "1px solid #E7EEDB" }}>
              <div className="text-[15px] font-semibold text-stone-800">Is this system registered with the vendor?</div>
              <div className="text-[13px] text-stone-500 mt-0.5 mb-2">
                Registering with the manufacturer is often needed to keep the warranty valid.
              </div>
              <div className="flex gap-2">
                {[{ label: "Yes", value: true }, { label: "No", value: false }].map(({ label, value }) => {
                  const selected = !!sysWarrantyRegistered === value;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setSysWarrantyRegistered(value)}
                      className="rounded-full px-5 py-1.5"
                      style={{ background: selected ? PRIMARY : "white", border: selected ? "none" : "1px solid #D8D5CB" }}
                    >
                      <span className="text-[14.5px] font-semibold" style={{ color: selected ? "white" : "#5F5B50" }}>{label}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <SelectModal
            visible={warrantyTypeDropdownIndex !== null}
            title="Warranty type"
            options={WARRANTY_TYPES.map((t) => ({ value: t, label: t }))}
            selectedValue={warrantyTypeDropdownIndex !== null ? warrantyList[warrantyTypeDropdownIndex]?.type : null}
            onSelect={(value) => {
              updateWarrantyRow(warrantyTypeDropdownIndex, { type: value });
              setWarrantyTypeDropdownIndex(null);
            }}
            onClose={() => setWarrantyTypeDropdownIndex(null)}
            allowCustom
            customLabel="Custom type..."
            customTitle="Custom warranty type"
            customPlaceholder="e.g. Compressor, Sealed system"
          />
        </>
      )}

      {kind === "furniture" && (
        <>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          >
            {ROOMS.map((r) => (
              <option key={r} value={r}>{r}</option>
            ))}
          </select>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Estimated value ($)"
            inputMode="decimal"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />

          <PhotoPicker photoUrl={photoUrl} onChange={setPhotoUrl} />
        </>
      )}
    </>
  );
}
