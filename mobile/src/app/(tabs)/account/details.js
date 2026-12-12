import { useRouter } from "expo-router";
import { useAppData } from "../../../lib/app-data-context.js";
import AccountDetailsScreen from "../../../screens/AccountDetailsScreen.js";

export default function AccountDetails() {
  const router = useRouter();
  const { profile, saveProfile } = useAppData();

  return (
    <AccountDetailsScreen
      profile={profile}
      onBack={() => router.back()}
      onSave={async (next) => {
        await saveProfile(next);
        router.back();
      }}
      onChangeEmail={() => router.push("/account/change-email")}
    />
  );
}
