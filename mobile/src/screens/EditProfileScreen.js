import { useState } from "react";
import { KeyboardAvoidingView, Platform, ScrollView, View, Text, TextInput, Pressable } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { PRIMARY, STATUS_COLOR } from "../lib/constants.js";
import { CURRENT_YEAR, money } from "../lib/forecast.js";
import { isValidPhoneNumber, joinPhone, splitPhone } from "../lib/country-codes.js";
import { checkSignupAvailability } from "../lib/db.js";
import CurrencyInput from "../components/CurrencyInput.js";
import PhoneField from "../components/PhoneField.js";
import BackButton from "../components/BackButton.js";
import { formSnapshot, formChanged } from "../lib/form-changes.js";
import { useLeaveGuard } from "../lib/use-leave-guard.js";

const MIN_YEAR_BUILT = CURRENT_YEAR - 150;

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };

// First and last name to start the form with. Accounts made since sign-up began
// asking for both have them saved separately; older ones only have one `name`,
// which is split at its first space.
function initialNames(profile) {
  if (profile.firstName || profile.lastName) return { first: profile.firstName || "", last: profile.lastName || "" };
  const [first = "", ...rest] = (profile.name || "").trim().split(/\s+/);
  return { first, last: rest.join(" ") };
}

export default function EditProfileScreen({ profile, onBack, onSave, onChangeEmail }) {
  const names = initialNames(profile);
  const savedPhone = splitPhone(profile.phone);
  const [firstName, setFirstName] = useState(names.first);
  const [lastName, setLastName] = useState(names.last);
  const [phone, setPhone] = useState(savedPhone.digits);
  const [countryIso2, setCountryIso2] = useState(savedPhone.iso2);
  const [propertyName, setPropertyName] = useState(profile.propertyName || "");
  const [address, setAddress] = useState(profile.address || "");
  const [propertyValue, setPropertyValue] = useState(profile.propertyValue != null ? String(profile.propertyValue) : "");
  const [bedrooms, setBedrooms] = useState(profile.bedrooms != null ? String(profile.bedrooms) : "");
  const [bathrooms, setBathrooms] = useState(profile.bathrooms != null ? String(profile.bathrooms) : "");
  const [yearBuilt, setYearBuilt] = useState(profile.yearBuilt != null ? String(profile.yearBuilt) : "");
  const [purchasePrice, setPurchasePrice] = useState(profile.purchasePrice != null ? String(profile.purchasePrice) : "");
  const [error, setError] = useState("");
  const [saving, setSaving] = useState(false);
  const insets = useSafeAreaInsets();
  // Back asks "Continue without saving?" once anything has been changed.
  const currentSnapshot = formSnapshot({
    firstName, lastName, phone, countryIso2, propertyName, address, propertyValue, bedrooms, bathrooms, yearBuilt, purchasePrice,
  });
  const [openedSnapshot] = useState(currentSnapshot);
  const { guard: guardLeave, dialog: leaveDialog } = useLeaveGuard(formChanged(openedSnapshot, currentSnapshot));
  // RentCast's own estimate is the source of truth while it has one — only
  // once RentCast couldn't find a value (or a user already overrode one
  // before this lock existed) does it become a plain user-entered number.
  const valueLockedByRentCast = profile.propertyValueSource === "RentCast";

  async function handleSubmit() {
    const first = firstName.trim();
    const last = lastName.trim();
    if (!first) return setError("Enter your first name.");
    if (!last) return setError("Enter your last name.");
    const phoneDigits = phone.replace(/\D/g, "");
    if (!phoneDigits) return setError("Enter your phone number.");
    if (!isValidPhoneNumber(phoneDigits, countryIso2)) return setError("Enter a valid phone number.");
    const fullPhone = joinPhone(countryIso2, phoneDigits);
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
    // Flags it as a manual override only when the number actually changed,
    // so the monthly RentCast refresh knows to protect it going forward.
    // Numeric columns come back from Supabase as strings, so both sides are
    // coerced to numbers before comparing.
    const previousValue = profile.propertyValue != null ? Number(profile.propertyValue) : null;
    const valueChanged = value !== previousValue;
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
      await onSave({
        name: `${first} ${last}`,
        firstName: first,
        lastName: last,
        phone: fullPhone,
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
    <KeyboardAvoidingView behavior={Platform.OS === "ios" ? "padding" : undefined} style={{ flex: 1 }}>
    <ScrollView
      className="flex-1 bg-[#F5F8F0] px-4"
      style={{ paddingTop: insets.top + 20 }}
      showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled"
    >
      <BackButton onPress={guardLeave(onBack)} disabled={saving} className="mb-3" />

      <Text className="text-[17px] font-semibold text-stone-900 mb-4">Edit profile</Text>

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
      <Text className="text-[11px] text-stone-500 mb-1">Property name</Text>
      <TextInput
        value={propertyName}
        onChangeText={setPropertyName}
        placeholder="e.g. Main House"
        className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
        style={fieldStyle}
      />
      <Text className="text-[11px] text-stone-500 mb-1">Home address</Text>
      <TextInput
        value={address}
        onChangeText={setAddress}
        placeholder="e.g. 123 Main St"
        className="w-full mb-2 px-3 py-2 rounded-lg text-[13.5px]"
        style={fieldStyle}
      />
      <Text className="text-[11px] text-stone-500 mb-1">Estimated property value</Text>
      {valueLockedByRentCast ? (
        <>
          <View className="w-full mb-1 px-3 py-2 rounded-lg" style={{ backgroundColor: "#F2F0EA", borderWidth: 1, borderColor: "#E0E8D3" }}>
            <Text className="text-[13.5px] text-stone-500">{profile.propertyValue != null ? money(profile.propertyValue) : "—"}</Text>
          </View>
          <Text className="text-[11px] text-stone-400 mb-2">Pulled from RentCast — can&apos;t be edited manually.</Text>
        </>
      ) : (
        <CurrencyInput
          value={propertyValue}
          onChangeText={setPropertyValue}
          placeholder="450,000"
          className="w-full mb-2 rounded-lg"
        />
      )}
      <Text className="text-[11px] text-stone-500 mb-1">Purchase price</Text>
      <CurrencyInput
        value={purchasePrice}
        onChangeText={setPurchasePrice}
        placeholder="380,000"
        className="w-full mb-2 rounded-lg"
      />
      <View className="flex-row gap-2 mb-1">
        <Text className="flex-1 text-[11px] text-stone-500">Bedrooms</Text>
        <Text className="flex-1 text-[11px] text-stone-500">Bathrooms</Text>
        <Text className="flex-1 text-[11px] text-stone-500">Year built</Text>
      </View>
      <View className="flex-row gap-2 mb-3">
        <TextInput
          value={bedrooms}
          onChangeText={setBedrooms}
          placeholder="e.g. 3"
          inputMode="numeric"
          className="flex-1 px-3 py-2 rounded-lg text-[13.5px]"
          style={fieldStyle}
        />
        <TextInput
          value={bathrooms}
          onChangeText={setBathrooms}
          placeholder="e.g. 2.5"
          inputMode="decimal"
          className="flex-1 px-3 py-2 rounded-lg text-[13.5px]"
          style={fieldStyle}
        />
        <TextInput
          value={yearBuilt}
          onChangeText={setYearBuilt}
          placeholder="e.g. 1998"
          inputMode="numeric"
          maxLength={4}
          className="flex-1 px-3 py-2 rounded-lg text-[13.5px]"
          style={fieldStyle}
        />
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
