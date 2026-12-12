import { useRouter } from "expo-router";
import { useAppData } from "../../../lib/app-data-context.js";
import HouseDetailsScreen from "../../../screens/HouseDetailsScreen.js";

export default function HouseDetails() {
  const router = useRouter();
  const { profile, saveProfile } = useAppData();

  return (
    <HouseDetailsScreen
      profile={profile}
      onBack={() => router.back()}
      onSave={async (next) => {
        await saveProfile(next);
        router.back();
      }}
    />
  );
}
