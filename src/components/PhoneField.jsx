import { COUNTRY_CODES } from "../lib/country-codes.js";

const fieldStyle = { border: "1px solid #E0E8D3" };

// A phone number as a country picker (flag and dial code) next to the digits.
// Controlled: the parent holds the digits and the country (iso2) and builds
// the saved "+<dial><digits>" number with joinPhone() from country-codes.js.
export default function PhoneField({ label = "Phone number", value, onChange, countryIso2, onChangeCountry }) {
  return (
    <div className="mb-2">
      <div className="text-[12.5px] text-stone-500 mb-1">{label}</div>
      <div className="flex gap-2">
        <select
          value={countryIso2}
          onChange={(e) => onChangeCountry(e.target.value)}
          aria-label="Country code"
          className="px-2 py-2 rounded-lg text-[15.5px]"
          style={fieldStyle}
        >
          {COUNTRY_CODES.map((c) => (
            <option key={c.iso2} value={c.iso2}>{c.flag} {c.dial}</option>
          ))}
        </select>
        <input
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder="Phone number"
          inputMode="tel"
          className="flex-1 min-w-0 px-3 py-2 rounded-lg text-[15.5px]"
          style={fieldStyle}
        />
      </div>
    </div>
  );
}
