import { useState } from "react";
import { KeyboardAvoidingView, Platform, View, Text, Pressable, TextInput, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronDown } from "lucide-react-native";
import { PRIMARY, STATUS_COLOR, systemName } from "../lib/constants.js";
import { TODAY, money } from "../lib/forecast.js";
import { checkExpense } from "../lib/expense-check.js";
import { toHours, completionCostTotal, costDetailsProblem } from "../lib/task-completion.js";
import SelectModal from "../components/SelectModal.js";
import FieldWarning from "../components/FieldWarning.js";
import { DateField } from "../components/ItemFields.js";
import BackButton from "../components/BackButton.js";
import PhotoPicker from "../components/PhotoPicker.js";
import CurrencyInput from "../components/CurrencyInput.js";

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };

const TIME_UNITS = [
  { value: "minutes", label: "Minutes" },
  { value: "hours", label: "Hours" },
  { value: "days", label: "Days" },
];

// Shared by the "No cost", "I did it myself" and "I hired someone" branches —
// logging time doesn't depend on there being a cost to go with it, and for a
// hired job it's how long the work took.
function TimeSpentField({ label = "Time spent (optional)", hint, value, onChangeText, unit, onOpenUnitPicker }) {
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
          onPress={onOpenUnitPicker}
          className="flex-row items-center justify-between px-3 py-2 rounded-lg"
          style={[fieldStyle, { width: 120 }]}
        >
          <Text className="text-[13.5px] text-stone-800">{TIME_UNITS.find((u) => u.value === unit)?.label}</Text>
          <ChevronDown size={14} color="#78716c" />
        </Pressable>
      </View>
      {!!hint && <Text className="text-[11px] text-stone-400 mt-1">{hint}</Text>}
    </View>
  );
}

function ChoicePressable({ label, active, onPress, disabled }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className="flex-1 py-2.5 rounded-lg items-center"
      style={{ backgroundColor: active ? PRIMARY : "white", borderWidth: 1, borderColor: active ? PRIMARY : "#E0E8D3" }}
    >
      <Text className="text-[13px] font-semibold" style={{ color: active ? "white" : "#5F5B50" }}>{label}</Text>
    </Pressable>
  );
}

// Reached from the "Complete" action on a task — asks when it was done and
// whether it cost anything. A job done yourself logs materials, time spent and
// where the parts came from; a hired one logs labor, parts, the time the work
// took and who did it. Either way a cost needs an amount, and a task that
// cost nothing can still be completed - but with nothing logged the button
// says so ("Complete without details"). All before actually marking the task
// done.
export default function CompleteTaskScreen({ task, sys, onBack, onComplete }) {
  const insets = useSafeAreaInsets();
  const [completedDate, setCompletedDate] = useState(TODAY.toISOString().slice(0, 10));
  const [hasCost, setHasCost] = useState(null);
  const [diy, setDiy] = useState(null);
  const [partsCost, setPartsCost] = useState("");
  const [laborCost, setLaborCost] = useState("");
  const [timeSpent, setTimeSpent] = useState("");
  const [timeUnit, setTimeUnit] = useState("hours");
  const [timeUnitDropdownOpen, setTimeUnitDropdownOpen] = useState(false);
  const [vendor, setVendor] = useState("");
  const [receiptPhotoUrl, setReceiptPhotoUrl] = useState("");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");

  // Any change to the form clears a message left over from the last attempt.
  function chooseHasCost(value) {
    setHasCost(value);
    setError("");
  }
  // Doing it yourself and hiring someone ask for different things, and the
  // vendor box means a different thing in each (where the parts came from vs.
  // who did the work) - so switching clears what only made sense for the
  // other choice, rather than carrying it over.
  function chooseDiy(value) {
    if (value !== diy) {
      setLaborCost("");
      setVendor("");
    }
    setDiy(value);
    setError("");
  }
  function changeCost(setter) {
    return (text) => {
      setter(text);
      setError("");
    };
  }

  // Warns when the job's total comes to something unusually high for upkeep
  // (or more than the whole system would cost to replace).
  const costTotal = completionCostTotal({ diy, partsCost, laborCost });
  // Hours typed on the "No cost" path (null when nothing usable was entered).
  const noCostTimeHours = toHours(timeSpent, timeUnit);
  const costCheck =
    hasCost && diy !== null
      ? checkExpense({
          amount: costTotal,
          category: "Maintenance",
          systemName: sys ? systemName(sys) : null,
          replacementCost: sys?.replacementCost,
          label: `${diy ? "Materials" : "Parts and labor"} totaling ${money(costTotal)}`,
        })
      : null;

  async function finish(cost) {
    setSaving(true);
    setError("");
    try {
      await onComplete(cost, completedDate);
    } catch (err) {
      // Without this, a failure here left the screen just sitting there with
      // no feedback — looking "stuck" on the same form, since the screen
      // only navigates back (in the route file) after onComplete resolves.
      // The real reason is shown underneath in dev, so it's not a mystery
      // next time — a shipped build only shows the friendly line.
      setError(__DEV__ && err?.message ? `Couldn't complete the task.\n${err.message}` : "Couldn't complete the task. Try again.");
    } finally {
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
        <BackButton onPress={onBack} className="mb-3" />

        <Text className="text-[17px] font-semibold text-stone-900 mb-1">Complete task</Text>
        <Text className="text-[12.5px] text-stone-500 mb-4" numberOfLines={1}>
          {task.title}{sys ? ` · ${systemName(sys)}` : ""}
        </Text>

        <DateField label="Date completed" value={completedDate} onChange={setCompletedDate} />

        <Text className="text-[13px] font-semibold text-stone-800 mb-2 mt-2">Did this cost anything?</Text>
        <View className="flex-row gap-2 mb-4">
          <ChoicePressable label="No cost" active={hasCost === false} onPress={() => chooseHasCost(false)} disabled={saving} />
          <ChoicePressable label="Yes, add cost" active={hasCost === true} onPress={() => chooseHasCost(true)} disabled={saving} />
        </View>

        {hasCost === false && (
          <>
            <TimeSpentField
              hint={noCostTimeHours ? undefined : "Nothing logged yet. Add how long it took to keep a useful history, or complete it without details."}
              value={timeSpent}
              onChangeText={changeCost(setTimeSpent)}
              unit={timeUnit}
              onOpenUnitPicker={() => setTimeUnitDropdownOpen(true)}
            />

            {!!error && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}

            <Pressable
              onPress={() => finish(noCostTimeHours ? { diy: true, timeSpentHours: noCostTimeHours, partsCost: null, laborCost: null, vendor: null } : null)}
              disabled={saving}
              className="w-full py-2.5 rounded-lg items-center mb-6"
              style={{ backgroundColor: PRIMARY, opacity: saving ? 0.6 : 1 }}
            >
              <Text className="text-[13.5px] font-semibold text-white">
                {saving ? "Saving..." : noCostTimeHours ? "Complete task" : "Complete without details"}
              </Text>
            </Pressable>
          </>
        )}

        {hasCost === true && (
          <>
            <Text className="text-[13px] font-semibold text-stone-800 mb-2">Did you do it yourself, or hire someone?</Text>
            <View className="flex-row gap-2 mb-4">
              <ChoicePressable label="I did it myself" active={diy === true} onPress={() => chooseDiy(true)} disabled={saving} />
              <ChoicePressable label="I hired someone" active={diy === false} onPress={() => chooseDiy(false)} disabled={saving} />
            </View>

            {diy !== null && (
              <>
                {diy ? (
                  <View className="mb-2">
                    <Text className="text-[11px] text-stone-500 mb-1">Materials cost</Text>
                    <CurrencyInput value={partsCost} onChangeText={changeCost(setPartsCost)} placeholder="0" className="w-full rounded-lg" />
                  </View>
                ) : (
                  <View className="flex-row gap-2 mb-2">
                    <View className="flex-1">
                      <Text className="text-[11px] text-stone-500 mb-1">Labor cost</Text>
                      <CurrencyInput value={laborCost} onChangeText={changeCost(setLaborCost)} placeholder="0" className="w-full rounded-lg" />
                    </View>
                    <View className="flex-1">
                      <Text className="text-[11px] text-stone-500 mb-1">Parts cost (optional)</Text>
                      <CurrencyInput value={partsCost} onChangeText={changeCost(setPartsCost)} placeholder="0" className="w-full rounded-lg" />
                    </View>
                  </View>
                )}

                <FieldWarning check={costCheck} />

                <TimeSpentField
                  label={diy ? "Time spent (optional)" : "Time the job took (optional)"}
                  value={timeSpent}
                  onChangeText={setTimeSpent}
                  unit={timeUnit}
                  onOpenUnitPicker={() => setTimeUnitDropdownOpen(true)}
                />

                <View className="mb-4">
                  <Text className="text-[11px] text-stone-500 mb-1">{diy ? "Parts vendor (optional)" : "Vendor name (optional)"}</Text>
                  <TextInput
                    value={vendor}
                    onChangeText={setVendor}
                    placeholder={diy ? "e.g. Home Depot" : "e.g. ABC Plumbing"}
                    className="w-full px-3 py-2 rounded-lg text-[13.5px]"
                    style={fieldStyle}
                  />
                </View>

                <View className="mb-4">
                  <Text className="text-[11px] text-stone-500 mb-1">Receipt / invoice photo (optional)</Text>
                  <PhotoPicker photoUrl={receiptPhotoUrl} onChange={setReceiptPhotoUrl} />
                  <Text className="text-[11px] text-stone-400 mt-1">
                    Filed under Documents → Maintenance Invoices{sys ? ` for ${systemName(sys)}` : ""}.
                  </Text>
                </View>

                {!!error && <Text className="text-[12px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}

                <Pressable
                  onPress={() => {
                    // A cost needs an amount (otherwise this would log a $0
                    // expense) - "No cost" above is for jobs that cost nothing.
                    const problem = costDetailsProblem({ diy, partsCost, laborCost });
                    if (problem) return setError(problem);
                    if (costCheck?.level === "blocked") return setError(costCheck.message);
                    setError("");
                    // Only what the chosen option asks for is saved: a DIY job has no labor.
                    finish({ partsCost, laborCost: diy ? "" : laborCost, diy, timeSpentHours: toHours(timeSpent, timeUnit), vendor, receiptPhotoUrl });
                  }}
                  disabled={saving}
                  className="w-full py-2.5 rounded-lg items-center mb-6"
                  style={{ backgroundColor: PRIMARY, opacity: saving ? 0.6 : 1 }}
                >
                  <Text className="text-[13.5px] font-semibold text-white">
                    {saving ? "Saving..." : costCheck && costCheck.level !== "blocked" ? "Complete anyway" : "Complete task"}
                  </Text>
                </Pressable>
              </>
            )}
          </>
        )}

        <SelectModal
          visible={timeUnitDropdownOpen}
          title="Time unit"
          options={TIME_UNITS}
          selectedValue={timeUnit}
          onSelect={(value) => {
            setTimeUnit(value);
            setTimeUnitDropdownOpen(false);
          }}
          onClose={() => setTimeUnitDropdownOpen(false)}
        />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
