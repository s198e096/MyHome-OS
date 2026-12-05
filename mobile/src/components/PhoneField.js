import { useState } from "react";
import { View, Text, Pressable, TextInput } from "react-native";
import { ChevronDown } from "lucide-react-native";
import { COUNTRY_CODES, findCountry } from "../lib/country-codes.js";
import SelectModal from "./SelectModal.js";

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };

// A phone number as a country picker (flag and dial code) next to the digits.
// Controlled: the parent holds the digits and the country (iso2) and builds the
// saved "+<dial><digits>" number with joinPhone() from lib/country-codes.js.
// Used on sign-up and on Edit profile, so both take a number the same way.
export default function PhoneField({
  label = "Phone number",
  value,
  onChangeText,
  countryIso2,
  onChangeCountry,
  inputClassName = "px-3 py-2.5 rounded-lg text-[13.5px]",
  className = "mb-2",
}) {
  const [pickerOpen, setPickerOpen] = useState(false);
  const country = findCountry(countryIso2);
  return (
    <View className={className}>
      <Text className="text-[11px] text-stone-500 mb-1">{label}</Text>
      <View className="flex-row gap-2">
        <Pressable
          onPress={() => setPickerOpen(true)}
          accessibilityLabel="Country code"
          className="flex-row items-center gap-1 px-3 rounded-lg active:opacity-60"
          style={fieldStyle}
        >
          <Text className="text-[13.5px]">
            {country.flag} {country.dial}
          </Text>
          <ChevronDown size={14} color="#78716c" />
        </Pressable>
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="Phone number"
          keyboardType="phone-pad"
          textContentType="telephoneNumber"
          className={`flex-1 ${inputClassName}`}
          style={fieldStyle}
        />
      </View>
      <SelectModal
        visible={pickerOpen}
        title="Country"
        options={COUNTRY_CODES.map((c) => ({ value: c.iso2, label: `${c.flag} ${c.name} (${c.dial})` }))}
        selectedValue={countryIso2}
        onSelect={(iso2) => {
          onChangeCountry(iso2);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}
