import { useRouter } from "expo-router";
import { useAppData } from "../lib/app-data-context.js";
import { systemName } from "../lib/constants.js";
import { problemMessage } from "../lib/problem-chat.js";
import ReportProblemScreen from "../screens/ReportProblemScreen.js";

// Reached from Home's "Report a problem in a system" action. Logs the
// problem against that system, then hands off to the AI chat, already
// sent as the first message of a fresh conversation. The chat remembers which
// problem it was started for, so the problem on the system's page can open it.
export default function ReportProblem() {
  const router = useRouter();
  const { systems, profile, addSystemProblem } = useAppData();

  async function handleSubmit(sys, description) {
    const problem = await addSystemProblem(sys.id, description);
    router.replace({
      pathname: "/ask",
      params: {
        name: profile?.name || "",
        prefill: problemMessage(systemName(sys), description),
        autoSend: "1",
        startNew: "1",
        problemId: problem.id,
      },
    });
  }

  return (
    <ReportProblemScreen
      systems={systems.filter((s) => !s.archived)}
      onBack={() => router.back()}
      onSubmit={handleSubmit}
    />
  );
}
