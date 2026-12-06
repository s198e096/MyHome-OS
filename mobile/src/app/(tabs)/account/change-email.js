import { useRouter } from "expo-router";
import { useAppData } from "../../../lib/app-data-context.js";
import ChangeEmailScreen from "../../../screens/ChangeEmailScreen.js";

export default function ChangeEmail() {
  const router = useRouter();
  const { profile } = useAppData();

  return <ChangeEmailScreen currentEmail={profile.email} onBack={() => router.back()} />;
}
