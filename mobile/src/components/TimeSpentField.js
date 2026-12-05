import { useState } from "react";
import { View, Text, Pressable, TextInput } from "react-native";
import { ChevronDown } from "lucide-react-native";
import { TIME_UNITS } from "../lib/task-completion.js";
import SelectModal from "./SelectModal.js";

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };

// An amount of time plus the unit it's in (minutes / hours / days). Controlled:
// the parent holds the text and the unit and converts them to hours with
// toHours() when saving. Used wherever time spent is logged - completing a task
// and adding an expense.
export default function TimeSpentField({ label = "Time spent (optional)", hint, value, onChangeText, unit, onChangeUnit }) {
  const [pickerOpen, setPickerOpen] = useState(false);
  return (
    <View className="mb-4">
      <Text className="text-[11px] text-stone-500 mb-1">{label}</Text>
      <View className="flex-row gap-2">
        <TextInput
          value={value}
          onChangeText={onChangeText}
          placeholder="e.g. 2"
          inputMode="decimal"
          className="flex-1 px-3 py-2 rounded-lg text-[13.5px]"
          style={fieldStyle}
        />
        <Pressable
          onPress={() => setPickerOpen(true)}
          className="flex-row items-center justify-between px-3 py-2 rounded-lg active:opacity-60"
          style={[fieldStyle, { width: 120 }]}
        >
          <Text className="text-[13.5px] text-stone-800">{TIME_UNITS.find((u) => u.value === unit)?.label}</Text>
          <ChevronDown size={14} color="#78716c" />
        </Pressable>
      </View>
      {!!hint && <Text className="text-[11px] text-stone-400 mt-1">{hint}</Text>}
      <SelectModal
        visible={pickerOpen}
        title="Time unit"
        options={TIME_UNITS}
        selectedValue={unit}
        onSelect={(value) => {
          onChangeUnit(value);
          setPickerOpen(false);
        }}
        onClose={() => setPickerOpen(false)}
      />
    </View>
  );
}
