import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, Text, TextInput, Pressable } from "react-native";
import * as Linking from "expo-linking";
import { PRIMARY, STATUS_COLOR } from "../lib/constants.js";
import { supabase } from "../lib/supabase.js";
import { checkSignupAvailability } from "../lib/db.js";
import BackButton from "../components/BackButton.js";
import PasswordField from "../components/PasswordField.js";

// Same redirect used everywhere else auth emails need to land back in the
// app itself (sign-up confirmation, password reset) rather than Supabase's
// default Site URL, which is the old, unmaintained web app.
const AUTH_REDIRECT_URL = Linking.createURL("/");

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };

// Changing the sign-in email goes through: re-entering the current password
// (so this can't be done with just an unlocked phone), then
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

    // Re-authenticate: confirms it's really the account owner making this
    // request, not just whoever is holding an already-unlocked phone.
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
      { emailRedirectTo: AUTH_REDIRECT_URL }
    );
    setSaving(false);

    if (updateError) return setError(updateError.message);
    setSent(true);
  }

  return (
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1 bg-[#F5F8F0] px-4"
        contentContainerStyle={{ paddingTop: 70, paddingBottom: 40 }}
        keyboardShouldPersistTaps="handled"
      >
        <BackButton onPress={onBack} disabled={saving} className="mb-3" />

        <Text className="text-[17px] font-semibold text-stone-900 mb-1">Update email</Text>

        {sent ? (
          <>
            <Text className="text-[13px] text-stone-500 mt-2 mb-4" style={{ lineHeight: 19 }}>
              We sent a confirmation link to both <Text className="font-semibold">{currentEmail}</Text> and{" "}
              <Text className="font-semibold">{newEmail.trim()}</Text>. Your sign-in email won&apos;t change until
              both links have been confirmed. If you didn&apos;t request this change, you can safely ignore both
              emails.
            </Text>
            <Pressable
              onPress={onBack}
              className="w-full py-3 rounded-lg items-center active:opacity-60"
              style={{ backgroundColor: PRIMARY }}
            >
              <Text className="text-white text-[13.5px] font-semibold">Done</Text>
            </Pressable>
          </>
        ) : (
          <>
            <Text className="text-[12.5px] text-stone-400 mb-4">Current: {currentEmail}</Text>

            <Text className="text-[11px] text-stone-500 mb-1">Current password</Text>
            <PasswordField
              value={password}
              onChangeText={setPassword}
              placeholder="Current password"
              textContentType="password"
              className="w-full mb-2 rounded-lg"
            />

            <Text className="text-[11px] text-stone-500 mb-1">New email</Text>
            <TextInput
              value={newEmail}
              onChangeText={setNewEmail}
              placeholder="New email"
              keyboardType="email-address"
              autoCapitalize="none"
              textContentType="emailAddress"
              className="w-full mb-3 px-3 py-2.5 rounded-lg text-[13.5px]"
              style={fieldStyle}
            />

            {error ? <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text> : null}

            <Pressable
              onPress={handleSubmit}
              disabled={saving}
              className="w-full py-3 rounded-lg items-center active:opacity-60"
              style={{ backgroundColor: PRIMARY, opacity: saving ? 0.6 : undefined }}
            >
              <Text className="text-white text-[13.5px] font-semibold">{saving ? "Please wait..." : "Send confirmation links"}</Text>
            </Pressable>
          </>
        )}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
