import { useRouter } from "expo-router";
import { useAppData } from "../../../lib/app-data-context.js";
import { useSession } from "../../../lib/auth-context.js";
import { useTutorial } from "../../../lib/tutorial-context.js";
import AnimatedTabScreen from "../../../components/AnimatedTabScreen.js";
import AccountScreen from "../../../screens/AccountScreen.js";

export default function Account() {
  const router = useRouter();
  const { profile, saveProfile } = useAppData();
  const { signOut } = useSession();
  const tutorial = useTutorial();

  return (
    <AnimatedTabScreen tabKey="account">
      <AccountScreen
        profile={profile}
        onOpenDetails={() => router.push("/account/details")}
        onOpenHouseDetails={() => router.push("/account/house-details")}
        onManagePlan={() => router.push("/account/plan")}
        onOpenNotifications={() => router.push("/account/notifications")}
        onOpenSupport={() => router.push("/account/support")}
        onSignOut={signOut}
        onDeleteAccount={() => router.push("/account/delete")}
        onChangeAvatar={(type) => saveProfile({ avatarType: type })}
        tutorial={tutorial?.step === 4 ? tutorial : null}
      />
    </AnimatedTabScreen>
  );
}
