import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, Text, TextInput, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PRIMARY, STATUS_COLOR } from "../lib/constants.js";
import { isValidPhoneNumber, joinPhone, splitPhone } from "../lib/country-codes.js";
import { checkSignupAvailability } from "../lib/db.js";
import PhoneField from "../components/PhoneField.js";
import BackButton from "../components/BackButton.js";
import { formSnapshot, formChanged } from "../lib/form-changes.js";
import { useLeaveGuard } from "../lib/use-leave-guard.js";

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };

// First and last name to start the form with. Accounts made since sign-up began
// asking for both have them saved separately; older ones only have one `name`,
// which is split at its first space.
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
  const insets = useSafeAreaInsets();
  const currentSnapshot = formSnapshot({ firstName, lastName, phone, countryIso2 });
  const [openedSnapshot] = useState(currentSnapshot);
  const { guard: guardLeave, dialog: leaveDialog } = useLeaveGuard(formChanged(openedSnapshot, currentSnapshot));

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
    // when it actually changed, since this account's own number would count as
    // "taken" too. (An older number saved without its dial code is the same
    // number as the one typed here.)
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
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
      <ScrollView
        className="flex-1 bg-[#F5F8F0] px-4"
        style={{ paddingTop: insets.top + 20 }}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <BackButton onPress={guardLeave(onBack)} disabled={saving} className="mb-3" />

        <Text className="text-[17px] font-semibold text-stone-900 mb-4">Account Details</Text>

        <View className="flex-row gap-2 mb-2">
          <View className="flex-1">
            <Text className="text-[11px] text-stone-500 mb-1">First name</Text>
            <TextInput
              value={firstName}
              onChangeText={setFirstName}
              placeholder="e.g. Jane"
              textContentType="givenName"
              className="w-full px-3 py-2 rounded-lg text-[13.5px]"
              style={fieldStyle}
            />
          </View>
          <View className="flex-1">
            <Text className="text-[11px] text-stone-500 mb-1">Last name</Text>
            <TextInput
              value={lastName}
              onChangeText={setLastName}
              placeholder="e.g. Doe"
              textContentType="familyName"
              className="w-full px-3 py-2 rounded-lg text-[13.5px]"
              style={fieldStyle}
            />
          </View>
        </View>

        {/* Not editable here directly: the email is what this account signs in
            with, and it is read from the sign-in session - a changed value was
            never saved. Changing it goes through its own re-authenticated flow
            (see ChangeEmailScreen) instead of this form's plain save. */}
        <Text className="text-[11px] text-stone-500 mb-1">Email</Text>
        <View className="w-full mb-1 px-3 py-2 rounded-lg flex-row items-center justify-between" style={{ backgroundColor: "#F2F0EA", borderWidth: 1, borderColor: "#E0E8D3" }}>
          <Text className="text-[13.5px] text-stone-500">{profile.email || "—"}</Text>
          <Pressable onPress={guardLeave(onChangeEmail)} disabled={saving} className="active:opacity-60" hitSlop={8}>
            <Text className="text-[12.5px] font-semibold" style={{ color: PRIMARY }}>Update email</Text>
          </Pressable>
        </View>
        <Text className="text-[11px] text-stone-400 mb-2">The email you sign in with. It can&apos;t be changed here directly.</Text>

        <PhoneField
          value={phone}
          onChangeText={setPhone}
          countryIso2={countryIso2}
          onChangeCountry={setCountryIso2}
          inputClassName="px-3 py-2 rounded-lg text-[13.5px]"
        />

        <Text className="text-[11px] text-stone-500 mb-1">Member since</Text>
        <View className="w-full mb-2 px-3 py-2 rounded-lg" style={{ backgroundColor: "#F2F0EA", borderWidth: 1, borderColor: "#E0E8D3" }}>
          <Text className="text-[13.5px] text-stone-500">{memberSinceLabel(profile.memberSince)}</Text>
        </View>

        {!!error && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}

        <Pressable
          onPress={handleSubmit}
          disabled={saving}
          className="w-full py-2.5 rounded-lg items-center active:opacity-60"
          style={{ backgroundColor: PRIMARY, opacity: saving ? 0.6 : undefined }}
        >
          <Text className="text-[13.5px] font-semibold text-white">{saving ? "Saving..." : "Save changes"}</Text>
        </Pressable>

        {leaveDialog}
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
