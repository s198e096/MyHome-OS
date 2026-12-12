import { View, Text, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronRight } from "lucide-react-native";
import BackButton from "../components/BackButton.js";

const CONTACT_EMAIL = "saifelattar@gmail.com";

const ROWS = [
  { key: "contact", label: "Contact us", sub: CONTACT_EMAIL },
  { key: "bug", label: "Report a bug/File a complaint", sub: "Tell us what went wrong" },
  { key: "feedback", label: "Feedback & suggestions", sub: "Tell us what you'd like to see" },
];

export default function SupportScreen({ onBack, onContact, onReportBug, onFeedback }) {
  const insets = useSafeAreaInsets();
  const handlers = { contact: onContact, bug: onReportBug, feedback: onFeedback };

  return (
    <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
      <BackButton className="mb-3" onPress={onBack} />

      <Text className="text-[17px] font-semibold text-stone-900 mb-4">Support</Text>

      <View className="rounded-xl bg-white px-3 mb-6" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
        {ROWS.map(({ key, label, sub }, i) => (
          <Pressable
            key={key}
            onPress={handlers[key]}
            className="flex-row items-center justify-between py-3 active:opacity-60"
            style={{ borderBottomWidth: i < ROWS.length - 1 ? 1 : 0, borderBottomColor: "#E7EEDB" }}
          >
            <View className="flex-1 min-w-0 pr-2">
              <Text className="text-[13.5px] text-stone-800">{label}</Text>
              <Text className="text-[11.5px] text-stone-400">{sub}</Text>
            </View>
            <ChevronRight size={15} color="#B8B4A8" />
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}
