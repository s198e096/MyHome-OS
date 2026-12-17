import { Platform } from "react-native";
import Constants from "expo-constants";
import { useRouter } from "expo-router";
import { db } from "../../../lib/db.js";
import SupportMessageScreen from "../../../screens/SupportMessageScreen.js";

export default function Feedback() {
  const router = useRouter();

  async function handleSubmit(message, category, photoUrls) {
    await db.supportMessages.add({
      type: "feedback",
      category,
      message,
      photoUrls,
      appVersion: Constants.expoConfig?.version,
      platform: Platform.OS,
    });
  }

  return <SupportMessageScreen type="feedback" onBack={() => router.back()} onSubmit={handleSubmit} />;
}
