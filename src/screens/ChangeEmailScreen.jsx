import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { PRIMARY, STATUS_COLOR } from "../lib/constants.js";
import { supabase } from "../lib/supabase.js";
import { checkSignupAvailability } from "../lib/db.js";

const fieldStyle = { border: "1px solid #E0E8D3" };

// Changing the sign-in email goes through: re-entering the current password
// (so this can't be done with just an unlocked device), then
// supabase.auth.updateUser({ email }) with Supabase's "Secure email change"
// setting on — that sends a confirmation link to BOTH the current and the
// new address, and the change only takes effect once both are clicked. The
// account keeps signing in with the old email until then.
export default function ChangeEmailScreen({ currentEmail, onBack }) {
  const [password, setPassword] = useState("");
  const [newEmail, setNewEmail] = useState("");
  const [error, setError] = useState("");
  const [sent, setSent] = useState(false);
  const [saving, setSaving] = useState(false);

  async function handleSubmit() {
    setError("");
    const trimmedEmail = newEmail.trim();
    if (!password) return setError("Enter your current password.");
    if (!trimmedEmail) return setError("Enter the new email address.");
    if (trimmedEmail.toLowerCase() === currentEmail.toLowerCase()) {
      return setError("That's already your current email.");
    }

    setSaving(true);

    const { error: signInError } = await supabase.auth.signInWithPassword({ email: currentEmail, password });
    if (signInError) {
      setSaving(false);
      return setError("Incorrect password.");
    }

    try {
      const { emailTaken } = await checkSignupAvailability(trimmedEmail, null);
      if (emailTaken) {
        setSaving(false);
        return setError("This email is already associated with an account.");
      }
    } catch {
      setSaving(false);
      return setError("Couldn't verify that email. Try again.");
    }

    const { error: updateError } = await supabase.auth.updateUser(
      { email: trimmedEmail },
      { emailRedirectTo: window.location.origin + "/" }
    );
    setSaving(false);

    if (updateError) return setError(updateError.message);
    setSent(true);
  }

  return (
    <div>
      <button onClick={onBack} disabled={saving} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Account Details
      </button>

      <div className="text-[19px] font-semibold text-stone-900 mb-1">Update email</div>

      {sent ? (
        <>
          <div className="text-[15px] text-stone-500 mt-2 mb-4" style={{ lineHeight: "19px" }}>
            We sent a confirmation link to both <span className="font-semibold">{currentEmail}</span> and{" "}
            <span className="font-semibold">{newEmail.trim()}</span>. Your sign-in email won&apos;t change until
            both links have been confirmed. If you didn&apos;t request this change, you can safely ignore both
            emails.
          </div>
          <button onClick={onBack} className="w-full py-3 rounded-lg text-center text-white text-[15.5px] font-semibold" style={{ background: PRIMARY }}>
            Done
          </button>
        </>
      ) : (
        <>
          <div className="text-[14.5px] text-stone-400 mb-4">Current: {currentEmail}</div>

          <div className="text-[12.5px] text-stone-500 mb-1">Current password</div>
          <input
            type="password"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            placeholder="Current password"
            autoComplete="current-password"
            className="w-full mb-2 px-3 py-2.5 rounded-lg text-[15.5px]"
            style={fieldStyle}
          />

          <div className="text-[12.5px] text-stone-500 mb-1">New email</div>
          <input
            type="email"
            value={newEmail}
            onChange={(e) => setNewEmail(e.target.value)}
            placeholder="New email"
            autoCapitalize="none"
            autoComplete="email"
            className="w-full mb-3 px-3 py-2.5 rounded-lg text-[15.5px]"
            style={fieldStyle}
          />

          {error && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</div>}

          <button
            onClick={handleSubmit}
            disabled={saving}
            className="w-full py-3 rounded-lg text-center text-white text-[15.5px] font-semibold"
            style={{ background: PRIMARY, opacity: saving ? 0.6 : 1 }}
          >
            {saving ? "Please wait..." : "Send confirmation links"}
          </button>
        </>
      )}
    </div>
  );
}
