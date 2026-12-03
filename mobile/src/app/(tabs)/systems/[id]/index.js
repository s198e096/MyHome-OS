import { useLocalSearchParams, useRouter } from "expo-router";
import { View, Text } from "react-native";
import { useAppData } from "../../../../lib/app-data-context.js";
import { useChat } from "../../../../lib/chat-context.js";
import { systemName } from "../../../../lib/constants.js";
import { findProblemConversation } from "../../../../lib/problem-chat.js";
import SystemDetail from "../../../../screens/SystemDetail.js";

export default function SystemDetailRoute() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { systemById, tasks, documents, warranties, systemProblems } = useAppData();
  const { conversations } = useChat();
  const sys = systemById(id);

  if (!sys) {
    return (
      <View className="flex-1 bg-[#F5F8F0] items-center justify-center">
        <Text className="text-stone-400 text-[13px]">System not found.</Text>
      </View>
    );
  }

  // Each reported problem, with the saved chat it started (if that chat still
  // exists on this phone) so the row can open it.
  const problems = systemProblems
    .filter((p) => p.systemId === sys.id)
    .slice()
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
    .map((p) => ({ ...p, chatId: findProblemConversation(conversations, p, systemName(sys))?.id || null }));

  return (
    <SystemDetail
      sys={sys}
      tasks={tasks.filter((t) => t.systemId === sys.id && !t.completed)}
      documents={documents.filter((d) => d.systemId === sys.id)}
      warranties={warranties.filter((w) => w.systemId === sys.id)}
      problems={problems}
      onBack={() => router.back()}
      onEdit={() => router.push(`/systems/${sys.id}/edit`)}
      onOpenTask={() => router.push("/tasks")}
      onOpenProblem={(p) => router.push({ pathname: "/ask", params: { conversationId: p.chatId } })}
      onOpenDocument={(d) => router.push(`/docs/system/${sys.id}?doc=${d.id}`)}
    />
  );
}
