// Root-level (not inside the Systems tab stack) so opening it from Home goes
// straight here instead of flashing the Systems list first, and so Back from
// the plan / new-system screens it opens returns to this page.
import { useRouter } from "expo-router";
import { useAppData } from "../lib/app-data-context.js";
import UpgradeSystemScreen from "../screens/UpgradeSystemScreen.js";

export default function UpgradeSystem() {
  const router = useRouter();
  const { systems, addSystemAtLimit } = useAppData();

  return (
    <UpgradeSystemScreen
      systems={systems}
      onBack={() => router.back()}
      // Replacing one system with another is a net-zero swap, so it's
      // exempt from the free-plan limit — only a genuinely new one counts.
      onPickNew={() => router.push(addSystemAtLimit() ? "/plan" : "/new-system")}
      onPickReplacement={(sys) => router.push({ pathname: "/new-system", params: { replaces: sys.id } })}
    />
  );
}
