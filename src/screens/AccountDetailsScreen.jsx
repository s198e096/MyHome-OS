import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { PRIMARY, STATUS_COLOR } from "../lib/constants.js";
import { isValidPhoneNumber, joinPhone, splitPhone } from "../lib/country-codes.js";
import { checkSignupAvailability } from "../lib/db.js";
import { formSnapshot, formChanged } from "../lib/form-changes.js";
import { useLeaveGuard } from "../lib/use-leave-guard.jsx";
import PhoneField from "../components/PhoneField.jsx";

const fieldStyle = { border: "1px solid #E0E8D3" };

// First and last name to start the form with. Accounts made since sign-up
// began asking for both have them saved separately; older ones only have one
// `name`, which is split at its first space.
function initialNames(profile) {
  if (profile.firstName || profile.lastName) return { first: profile.firstName || "", last: profile.lastName || "" };
  const [first = "", ...rest] = (profile.name || "").trim().split(/\s+/);
  return { first, last: rest.join(" ") };
}

function memberSinceLabel(isoDate) {
  if (!isoDate) return "—";
  return new Date(isoDate).toLocaleDateString("en-US", { month: "long", year: "numeric" });
}

// The personal half of the old combined Edit Profile form - name, phone,
// email (read-only, its own re-authenticated change flow) and when the
// account was created. House/property fields live in HouseDetailsScreen.
export default function AccountDetailsScreen({ profile, onBack, onSave, onChangeEmail }) {
  const names = initialNames(profile);
  const savedPhone = splitPhone(profile.phone);
  const [firstName, setFirstName] = useState(names.first);
  const [lastName, setLastName] = useState(names.last);
  const [phone, setPhone] = useState(savedPhone.digits);
  const [countryIso2, setCountryIso2] = useState(savedPhone.iso2);
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const currentSnapshot = formSnapshot({ firstName, lastName, phone, countryIso2 });
  const [openedSnapshot] = useState(currentSnapshot);
  const { guard, dialog } = useLeaveGuard(formChanged(openedSnapshot, currentSnapshot));

  async function handleSubmit() {
    const first = firstName.trim();
    const last = lastName.trim();
    if (!first) return setError("Enter your first name.");
    if (!last) return setError("Enter your last name.");
    const phoneDigits = phone.replace(/\D/g, "");
    if (!phoneDigits) return setError("Enter your phone number.");
    if (!isValidPhoneNumber(phoneDigits, countryIso2)) return setError("Enter a valid phone number.");
    const fullPhone = joinPhone(countryIso2, phoneDigits);
    setError("");
    setSaving(true);
    // A number that belongs to another account can't be taken - checked only
    // when it actually changed, since this account's own number would count
    // as "taken" too.
    const savedDigits = (profile.phone || "").replace(/\D/g, "");
    if (fullPhone.replace(/\D/g, "") !== savedDigits && phoneDigits !== savedDigits) {
      try {
        const { phoneTaken } = await checkSignupAvailability(null, fullPhone);
        if (phoneTaken) {
          setSaving(false);
          return setError("This phone number is already associated with an account.");
        }
      } catch {
        setSaving(false);
        return setError("Couldn't verify your phone number. Try again.");
      }
    }
    try {
      await onSave({ name: `${first} ${last}`, firstName: first, lastName: last, phone: fullPhone });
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

      <div className="text-[19px] font-semibold text-stone-900 mb-4">Account Details</div>

      <div className="flex gap-2 mb-2">
        <div className="flex-1">
          <div className="text-[12.5px] text-stone-500 mb-1">First name</div>
          <input
            value={firstName}
            onChange={(e) => setFirstName(e.target.value)}
            placeholder="e.g. Jane"
            className="w-full px-3 py-2 rounded-lg text-[15.5px]"
            style={fieldStyle}
          />
        </div>
        <div className="flex-1">
          <div className="text-[12.5px] text-stone-500 mb-1">Last name</div>
          <input
            value={lastName}
            onChange={(e) => setLastName(e.target.value)}
            placeholder="e.g. Doe"
            className="w-full px-3 py-2 rounded-lg text-[15.5px]"
            style={fieldStyle}
          />
        </div>
      </div>

      {/* Not editable here directly: the email is what this account signs in
          with, and it is read from the sign-in session. Changing it goes
          through its own re-authenticated flow (see ChangeEmailScreen). */}
      <div className="text-[12.5px] text-stone-500 mb-1">Email</div>
      <div
        className="w-full mb-1 px-3 py-2 rounded-lg flex items-center justify-between"
        style={{ background: "#F2F0EA", border: "1px solid #E0E8D3" }}
      >
        <span className="text-[15.5px] text-stone-500">{profile.email || "—"}</span>
        <button onClick={guard(onChangeEmail)} disabled={saving} className="text-[14.5px] font-semibold" style={{ color: PRIMARY }}>
          Update email
        </button>
      </div>
      <div className="text-[12.5px] text-stone-400 mb-2">The email you sign in with. It can&apos;t be changed here directly.</div>

      <PhoneField value={phone} onChange={setPhone} countryIso2={countryIso2} onChangeCountry={setCountryIso2} />

      <div className="text-[12.5px] text-stone-500 mb-1">Member since</div>
      <div className="w-full mb-2 px-3 py-2 rounded-lg" style={{ background: "#F2F0EA", border: "1px solid #E0E8D3" }}>
        <span className="text-[15.5px] text-stone-500">{memberSinceLabel(profile.memberSince)}</span>
      </div>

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
