import { useState } from "react";
import { Sparkles, Calculator, Plus, X } from "lucide-react";
import { PRIMARY, ACCENT_YELLOW, STATUS_COLOR, CATEGORY_META, ROOMS, FILTER_OPTIONS } from "../lib/constants.js";
import { systemFields, CONDITION_OPTIONS } from "../lib/system-fields.js";
import { scannedModelNumber, labelFillSummary } from "../lib/scan-result.js";
import { manufactureDateToInstalled } from "../lib/manufacture-date.js";
import { scanSystemLabel } from "../lib/db.js";
import PhotoPicker from "./PhotoPicker.jsx";
import MultiPhotoPicker from "./MultiPhotoPicker.jsx";

// Tiles that only open a sub-picker (see SystemTypePicker) never get saved as
// a real category, so editing an existing system shouldn't offer them.
const GROUP_ONLY_CATEGORIES = new Set([
  "hvac", "structure", "roof", "roof_ventilation", "plumbing", "electrical", "garage", "garden", "security", "fire_safety",
]);

export default function ItemFields({
  kind, systems, isEdit,
  title, setTitle,
  dueDate, setDueDate,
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

  const fields = kind === "system" ? systemFields(sysCategory, sysSystemType) : null;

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
        <input
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder={
            kind === "task" ? "e.g. Replace air filter" :
            kind === "furniture" ? "e.g. Sofa, Dining table" :
            "e.g. Water heater receipt"
          }
          className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
          style={{ border: "1px solid #E0E8D3" }}
        />
      )}

      {kind === "task" && (
        <input
          type="date"
          value={dueDate}
          onChange={(e) => setDueDate(e.target.value)}
          className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
          style={{ border: "1px solid #E0E8D3" }}
        />
      )}

      {kind === "expense" && (
        <>
          <input
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            placeholder="Amount"
            inputMode="decimal"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
          <input
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder="Note (e.g. Gutter cleaning)"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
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
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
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
        <select
          value={systemId}
          onChange={(e) => setSystemId(e.target.value)}
          className="w-full mb-3 px-3 py-2 rounded-lg text-[13.5px]"
          style={{ border: "1px solid #E0E8D3" }}
        >
          <option value="">General (no system)</option>
          {systems.map((s) => (
            <option key={s.id} value={s.id}>{s.brand} {s.model}</option>
          ))}
        </select>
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
              className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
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
                  className="w-full mb-3 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12.5px] font-semibold"
                  style={{ background: ACCENT_YELLOW, color: PRIMARY, opacity: scanning ? 0.6 : 1 }}
                >
                  <Sparkles size={15} />
                  {scanning ? "Reading label..." : "Auto-fill with AI"}
                </button>
              )}
              {scanNote && (
                <div className="text-[12px] mb-2" style={{ color: STATUS_COLOR.green }}>
                  {scanNote.message}
                  {scanNote.hint && <div className="mt-0.5">{scanNote.hint}</div>}
                </div>
              )}
              {scanError && <div className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{scanError}</div>}
              {sysManualUrl && (
                <div className="text-[12px] mb-2" style={{ color: STATUS_COLOR.green }}>
                  Found the owner's manual — it'll be attached to this system's Documents when you save.
                </div>
              )}
            </>
          )}

          {fields.brand && (
            <input
              value={sysBrand}
              onChange={(e) => setSysBrand(e.target.value)}
              placeholder={fields.brand.placeholder}
              className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
              style={{ border: "1px solid #E0E8D3" }}
            />
          )}
          {fields.model && (
            <input
              value={sysModel}
              onChange={(e) => setSysModel(e.target.value)}
              placeholder={fields.model.placeholder}
              className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
              style={{ border: "1px solid #E0E8D3" }}
            />
          )}
          {fields.serial && (
            <input
              value={sysSerial}
              onChange={(e) => setSysSerial(e.target.value)}
              placeholder={fields.serial.placeholder}
              className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
              style={{ border: "1px solid #E0E8D3" }}
            />
          )}

          {fields.typeField && (
            <>
              <div className="text-[11px] text-stone-500 mb-1">{fields.typeField.label}</div>
              <select
                value={sysSystemType}
                onChange={(e) => setSysSystemType(e.target.value)}
                className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
                style={{ border: "1px solid #E0E8D3" }}
              >
                <option value="">Select...</option>
                {fields.typeField.options.map((o) => (
                  <option key={o.key} value={o.key}>{o.label}</option>
                ))}
              </select>
            </>
          )}

          {fields.condition && (
            <div className="mb-2">
              <div className="text-[11px] text-stone-500 mb-1">Condition</div>
              <div className="flex flex-wrap gap-2">
                {CONDITION_OPTIONS.map((o) => {
                  const selected = sysCondition === o.key;
                  return (
                    <button
                      key={o.key}
                      type="button"
                      onClick={() => setSysCondition(o.key)}
                      className="rounded-full px-3 py-1.5 text-[12.5px] font-semibold"
                      style={{
                        background: selected ? PRIMARY : "white",
                        color: selected ? "white" : "#5F5B50",
                        border: selected ? "none" : "1px solid #D8D5CB",
                      }}
                    >
                      {o.label}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          {fields.size && (
            <input
              value={sysSize}
              onChange={(e) => setSysSize(e.target.value)}
              placeholder={fields.size.placeholder}
              className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
              style={{ border: "1px solid #E0E8D3" }}
            />
          )}

          {sysCategory === "hvac_indoor" && (
            <div className="rounded-xl bg-white p-3 mb-2" style={{ border: "1px solid #E0E8D3" }}>
              <div className="text-[13px] font-semibold text-stone-800 mb-2">Filter size</div>
              <div className="flex flex-wrap gap-2 mb-2">
                {FILTER_OPTIONS.map((f) => {
                  const selected = sysFilterSize === f.key;
                  return (
                    <button
                      key={f.key}
                      type="button"
                      onClick={() => setSysFilterSize(f.key)}
                      className="rounded-full px-3 py-1.5 text-[12.5px] font-semibold"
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
                <div className="rounded-lg px-3 py-2 text-[12px] flex items-start gap-2" style={{ background: "#EAF1F8", color: "#3B5169" }}>
                  <Calculator size={15} className="flex-shrink-0 mt-0.5" />
                  <span>
                    Filter reminder set automatically: every {FILTER_OPTIONS.find((f) => f.key === sysFilterSize)?.days} days, based on filter size — not a fixed guess.
                  </span>
                </div>
              )}
            </div>
          )}

          {fields.location && (
            <input
              value={sysLocation}
              onChange={(e) => setSysLocation(e.target.value)}
              placeholder="Location (e.g. Attic, Garage, Kitchen)"
              className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
              style={{ border: "1px solid #E0E8D3" }}
            />
          )}

          <div className="text-[11px] text-stone-500 mb-1">Purchase date</div>
          <input
            type="date"
            value={sysPurchaseDate}
            onChange={(e) => setSysPurchaseDate(e.target.value)}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />

          <input
            value={sysPurchasePrice}
            onChange={(e) => setSysPurchasePrice(e.target.value)}
            placeholder="Purchase price ($)"
            inputMode="decimal"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
          <input
            value={sysLifeYears}
            onChange={(e) => setSysLifeYears(e.target.value)}
            placeholder="Expected life (years)"
            inputMode="numeric"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />
          <input
            value={sysReplacementCost}
            onChange={(e) => setSysReplacementCost(e.target.value)}
            placeholder="Estimated replacement cost ($)"
            inputMode="decimal"
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />

          <div className="text-[11px] text-stone-500 mb-1">Warranty expiration (optional)</div>
          <input
            type="date"
            value={sysWarranty}
            onChange={(e) => setSysWarranty(e.target.value)}
            className="w-full mb-3 px-3 py-2 rounded-lg text-[13.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />

          <div className="text-[13px] font-semibold text-stone-800 mb-2">Warranties (optional)</div>
          {warrantyList.map((w, i) => (
            <div key={i} className="rounded-lg p-2 mb-2" style={{ border: "1px solid #E0E8D3" }}>
              <div className="flex items-center gap-2 mb-2">
                <input
                  value={w.type}
                  onChange={(e) => setWarrantyList((ws) => ws.map((row, j) => (j === i ? { ...row, type: e.target.value } : row)))}
                  placeholder="Type (e.g. Parts, Labor, Compressor)"
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg text-[13px]"
                  style={{ border: "1px solid #E0E8D3" }}
                />
                <button
                  type="button"
                  onClick={() => setWarrantyList((ws) => ws.filter((_, j) => j !== i))}
                  className="flex-shrink-0 rounded-full p-1.5"
                  style={{ background: "#F5F8F0" }}
                  aria-label="Remove warranty"
                >
                  <X size={14} color="#5F5B50" />
                </button>
              </div>
              <div className="flex items-center gap-2">
                <input
                  type="date"
                  value={w.expirationDate}
                  onChange={(e) => setWarrantyList((ws) => ws.map((row, j) => (j === i ? { ...row, expirationDate: e.target.value, estimated: false } : row)))}
                  className="flex-1 min-w-0 px-3 py-2 rounded-lg text-[13px]"
                  style={{ border: "1px solid #E0E8D3" }}
                />
                {w.estimated && <span className="flex-shrink-0 text-[11px] text-stone-400">Estimated</span>}
              </div>
            </div>
          ))}
          <button
            type="button"
            onClick={() => setWarrantyList((ws) => [...ws, { type: "General", expirationDate: "", estimated: false }])}
            className="w-full mb-3 flex items-center justify-center gap-1.5 py-2 rounded-lg text-[12.5px] font-semibold"
            style={{ border: "1px solid #D8D5CB", color: PRIMARY }}
          >
            <Plus size={14} /> Add warranty
          </button>

          <label className="flex items-center gap-2 mb-3 text-[12.5px] text-stone-700">
            <input
              type="checkbox"
              checked={sysWarrantyRegistered}
              onChange={(e) => setSysWarrantyRegistered(e.target.checked)}
            />
            Registered with the manufacturer
          </label>
        </>
      )}

      {kind === "furniture" && (
        <>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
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
            className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
            style={{ border: "1px solid #E0E8D3" }}
          />

          <PhotoPicker photoUrl={photoUrl} onChange={setPhotoUrl} />
        </>
      )}
    </>
  );
}
