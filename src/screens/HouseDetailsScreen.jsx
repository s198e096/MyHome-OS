import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { PRIMARY, STATUS_COLOR } from "../lib/constants.js";
import { TODAY, money } from "../lib/forecast.js";
import { buildFeatureSummary } from "../lib/propertyFeatures.js";
import { formSnapshot, formChanged } from "../lib/form-changes.js";
import { useLeaveGuard } from "../lib/use-leave-guard.jsx";

const CURRENT_YEAR = TODAY.getFullYear();
const MIN_YEAR_BUILT = CURRENT_YEAR - 150;
const fieldStyle = { border: "1px solid #E0E8D3" };

// The property half of the old combined Edit Profile form - name, address,
// value, purchase price, bed/bath, year built, plus the read-only feature
// summary onboarding/property-lookup built up. Personal fields live in
// AccountDetailsScreen.
export default function HouseDetailsScreen({ profile, onBack, onSave }) {
  const [propertyName, setPropertyName] = useState(profile.propertyName || "");
  const [address, setAddress] = useState(profile.address || "");
  const [propertyValue, setPropertyValue] = useState(profile.propertyValue != null ? String(profile.propertyValue) : "");
  const [bedrooms, setBedrooms] = useState(profile.bedrooms != null ? String(profile.bedrooms) : "");
  const [bathrooms, setBathrooms] = useState(profile.bathrooms != null ? String(profile.bathrooms) : "");
  const [yearBuilt, setYearBuilt] = useState(profile.yearBuilt != null ? String(profile.yearBuilt) : "");
  const [purchasePrice, setPurchasePrice] = useState(profile.purchasePrice != null ? String(profile.purchasePrice) : "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const currentSnapshot = formSnapshot({ propertyName, address, propertyValue, bedrooms, bathrooms, yearBuilt, purchasePrice });
  const [openedSnapshot] = useState(currentSnapshot);
  const { guard, dialog } = useLeaveGuard(formChanged(openedSnapshot, currentSnapshot));
  // RentCast's own estimate is the source of truth while it has one — only
  // once RentCast couldn't find a value (or a user already overrode one
  // before this lock existed) does it become a plain user-entered number.
  const valueLockedByRentCast = profile.propertyValueSource === "RentCast";
  const featureChips = buildFeatureSummary(profile);

  async function handleSubmit() {
    let value = null;
    if (propertyValue.trim()) {
      const num = parseFloat(propertyValue);
      if (isNaN(num) || num < 0) return setError("Enter a valid property value.");
      value = num;
    }
    let yearBuiltValue = null;
    if (yearBuilt.trim()) {
      const year = parseInt(yearBuilt, 10);
      if (isNaN(year) || year < MIN_YEAR_BUILT || year > CURRENT_YEAR) {
        return setError(`Enter a valid year built (${MIN_YEAR_BUILT}–${CURRENT_YEAR}).`);
      }
      yearBuiltValue = year;
    }
    const previousValue = profile.propertyValue != null ? Number(profile.propertyValue) : null;
    const valueChanged = value !== previousValue;
    setError("");
    setSaving(true);
    try {
      await onSave({
        propertyName: propertyName.trim(),
        address: address.trim(),
        propertyValue: value,
        ...(valueChanged ? { propertyValueSource: "Manual" } : {}),
        bedrooms: bedrooms.trim() ? parseInt(bedrooms, 10) : null,
        bathrooms: bathrooms.trim() ? parseFloat(bathrooms) : null,
        yearBuilt: yearBuiltValue,
        purchasePrice: purchasePrice.trim() ? parseFloat(purchasePrice) : null,
      });
    } catch {
      setError("Couldn't save. Try again.");
      setSaving(false);
    }
  }

  return (
    <div>
      <button onClick={guard(onBack)} disabled={saving} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Account
      </button>

      <div className="text-[19px] font-semibold text-stone-900 mb-4">House Details</div>

      <div className="text-[12.5px] text-stone-500 mb-1">Property name</div>
      <input
        value={propertyName}
        onChange={(e) => setPropertyName(e.target.value)}
        placeholder="e.g. Main House"
        className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
        style={fieldStyle}
      />
      <div className="text-[12.5px] text-stone-500 mb-1">Home address</div>
      <input
        value={address}
        onChange={(e) => setAddress(e.target.value)}
        placeholder="e.g. 123 Main St"
        className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
        style={fieldStyle}
      />
      <div className="text-[12.5px] text-stone-500 mb-1">Estimated property value</div>
      {valueLockedByRentCast ? (
        <>
          <div className="w-full mb-1 px-3 py-2 rounded-lg" style={{ background: "#F2F0EA", border: "1px solid #E0E8D3" }}>
            <span className="text-[15.5px] text-stone-500">{profile.propertyValue != null ? money(profile.propertyValue) : "—"}</span>
          </div>
          <div className="text-[12.5px] text-stone-400 mb-2">Pulled from RentCast — can&apos;t be edited manually.</div>
        </>
      ) : (
        <input
          value={propertyValue}
          onChange={(e) => setPropertyValue(e.target.value)}
          placeholder="450,000"
          inputMode="decimal"
          className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
          style={fieldStyle}
        />
      )}
      <div className="text-[12.5px] text-stone-500 mb-1">Purchase price</div>
      <input
        value={purchasePrice}
        onChange={(e) => setPurchasePrice(e.target.value)}
        placeholder="380,000"
        inputMode="decimal"
        className="w-full mb-2 px-3 py-2 rounded-lg text-[15.5px]"
        style={fieldStyle}
      />
      <div className="flex gap-2 mb-1">
        <div className="flex-1 text-[12.5px] text-stone-500">Bedrooms</div>
        <div className="flex-1 text-[12.5px] text-stone-500">Bathrooms</div>
        <div className="flex-1 text-[12.5px] text-stone-500">Year built</div>
      </div>
      <div className="flex gap-2 mb-3">
        <input
          value={bedrooms}
          onChange={(e) => setBedrooms(e.target.value)}
          placeholder="e.g. 3"
          inputMode="numeric"
          className="flex-1 min-w-0 px-3 py-2 rounded-lg text-[15.5px]"
          style={fieldStyle}
        />
        <input
          value={bathrooms}
          onChange={(e) => setBathrooms(e.target.value)}
          placeholder="e.g. 2.5"
          inputMode="decimal"
          className="flex-1 min-w-0 px-3 py-2 rounded-lg text-[15.5px]"
          style={fieldStyle}
        />
        <input
          value={yearBuilt}
          onChange={(e) => setYearBuilt(e.target.value)}
          placeholder="e.g. 1998"
          inputMode="numeric"
          maxLength={4}
          className="flex-1 min-w-0 px-3 py-2 rounded-lg text-[15.5px]"
          style={fieldStyle}
        />
      </div>

      {featureChips.length > 0 && (
        <>
          <div className="text-[12.5px] text-stone-500 mb-1">Property features</div>
          <div className="rounded-lg p-3 mb-3" style={{ background: "#F2F0EA", border: "1px solid #E0E8D3" }}>
            <div className="text-[14.5px] text-stone-600" style={{ lineHeight: "1.6" }}>{featureChips.join(" · ")}</div>
          </div>
        </>
      )}

      {error && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</div>}

      <button
        onClick={handleSubmit}
        disabled={saving}
        className="w-full py-2.5 rounded-lg text-[15.5px] font-semibold text-white"
        style={{ background: PRIMARY, opacity: saving ? 0.6 : 1 }}
      >
        {saving ? "Saving..." : "Save changes"}
      </button>

      {dialog}
    </div>
  );
}
