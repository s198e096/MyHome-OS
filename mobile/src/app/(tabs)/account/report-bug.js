import { Platform } from "react-native";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { db } from "../../../lib/db.js";
import SupportMessageScreen from "../../../screens/SupportMessageScreen.js";

export default function ReportBug() {
  const router = useRouter();

  async function handleSubmit(message, category) {
    await db.supportMessages.add({
      type: "bug",
      category,
      message,
      appVersion: Constants.expoConfig?.version,
      platform: Platform.OS,
    });
  }

  return <SupportMessageScreen type="bug" onBack={() => router.back()} onSubmit={handleSubmit} />;
}
