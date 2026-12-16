import { ScrollView, Text } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import ReportsSection from "../components/ReportsSection.js";
import BackButton from "../components/BackButton.js";

// Reached from Home's "Generate a House Report" action - buying/generating
// the two home report PDFs (previously tucked under Account > Notifications,
// which never really fit).
export default function HouseReportsScreen({ onBack, reports, onBuyReport, onGenerateReport, onRecheckReport }) {
  const insets = useSafeAreaInsets();

  return (
    <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
      <BackButton onPress={onBack} className="mb-3" />

      <Text className="text-[17px] font-semibold text-stone-900 mb-4">House Reports</Text>

      <ReportsSection reports={reports} onBuy={onBuyReport} onGenerate={onGenerateReport} onRecheck={onRecheckReport} />
    </ScrollView>
  );
}
