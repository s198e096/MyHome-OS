import * as Linking from "expo-linking";
import { useRouter } from "expo-router";
import SupportScreen from "../../../screens/SupportScreen.js";

const CONTACT_EMAIL = "saifelattar@gmail.com";

export default function Support() {
  const router = useRouter();

  return (
    <SupportScreen
      onBack={() => router.back()}
      onContact={() => Linking.openURL(`mailto:${CONTACT_EMAIL}`)}
      onReportBug={() => router.push("/account/report-bug")}
      onFeedback={() => router.push("/account/feedback")}
    />
  );
}
