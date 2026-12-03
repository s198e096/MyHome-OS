import { useLocalSearchParams, useRouter } from "expo-router";
import AskAssistantScreen from "../screens/AskAssistantScreen.js";

// The chat is a full-screen page opened on top of the tabs, not a tab itself.
// (It used to be a hidden tab, which the tab bar can't actually navigate to
// from another tab: the address changed to /ask and then snapped back to Home
// before the screen ever rendered.)
export default function Ask() {
  const router = useRouter();
  // `problemId`: the chat being started is for that reported problem.
  // `conversationId`: open that saved conversation (from a problem on a system's page).
  const { prefill, name, autoSend, startNew, problemId, conversationId } = useLocalSearchParams();

  return (
    <AskAssistantScreen
      onBack={() => (router.canGoBack() ? router.back() : router.replace("/"))}
      onUpgrade={() => router.push("/account/plan")}
      initialInput={prefill}
      name={name}
      autoSend={autoSend === "1"}
      startNew={startNew === "1"}
      problemId={typeof problemId === "string" ? problemId : undefined}
      conversationId={typeof conversationId === "string" ? conversationId : undefined}
    />
  );
}
