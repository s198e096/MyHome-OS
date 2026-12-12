import { useState } from "react";
import { View, Text, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronRight } from "lucide-react-native";
import { PRIMARY } from "../lib/constants.js";
import { REMINDER_HOUR_OPTIONS, reminderHourLabel } from "../lib/reminder-time.js";
import SelectModal from "../components/SelectModal.js";
import ReportsSection from "../components/ReportsSection.js";
import BackButton from "../components/BackButton.js";

// Task reminders (when they fire) plus the Home report section — the
// latter doesn't really belong under "Notifications", but it's kept here
// for now rather than given its own category yet.
export default function NotificationsSettingsScreen({
  onBack, reminderHour, onChangeReminderHour, reports, onBuyReport, onGenerateReport, onRecheckReport,
}) {
  const insets = useSafeAreaInsets();
  const [reminderPickerOpen, setReminderPickerOpen] = useState(false);

  return (
    <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
      <BackButton onPress={onBack} className="mb-3" />

      <Text className="text-[17px] font-semibold text-stone-900 mb-4">Notifications</Text>

      <View className="rounded-xl bg-white px-3 mb-4" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
        <Pressable onPress={() => setReminderPickerOpen(true)} className="flex-row items-center justify-between py-2.5 active:opacity-60">
          <View className="flex-1 min-w-0 pr-2">
            <Text className="text-[13.5px] text-stone-800">Task reminders</Text>
            <Text className="text-[11.5px] text-stone-400">A week before a task is due, and again on the day</Text>
          </View>
          <View className="flex-row items-center gap-1">
            <Text className="text-[13.5px] font-semibold" style={{ color: PRIMARY }}>{reminderHourLabel(reminderHour)}</Text>
            <ChevronRight size={15} color="#B8B4A8" />
          </View>
        </Pressable>
      </View>
      <SelectModal
        visible={reminderPickerOpen}
        title="Send reminders at"
        options={REMINDER_HOUR_OPTIONS}
        selectedValue={reminderHour}
        onSelect={(hour) => {
          setReminderPickerOpen(false);
          onChangeReminderHour(hour);
        }}
        onClose={() => setReminderPickerOpen(false)}
      />

      <View className="mb-6">
        <ReportsSection reports={reports} onBuy={onBuyReport} onGenerate={onGenerateReport} onRecheck={onRecheckReport} />
      </View>
    </ScrollView>
  );
}
