import { useLocalSearchParams, useNavigation, useRouter } from "expo-router";
import { View, Text } from "react-native";
import { useAppData } from "../../../../lib/app-data-context.js";
import { systemShortName } from "../../../../lib/constants.js";
import SystemDocsScreen from "../../../../screens/SystemDocsScreen.js";

export default function DocsBySystem() {
  // `doc`, when present, is a document to open straight away (from the
  // system's own page).
  const { id, doc } = useLocalSearchParams();
  const router = useRouter();
  const navigation = useNavigation();
  const { documents, systemById, deleteDocument } = useAppData();
  const sys = systemById(id);

  // A plain "back" lands on the Docs list when it's underneath this page, but
  // this page is also opened straight from a system's own page, which leaves
  // nothing under it in the Docs tab - there, "back" would drop to the first
  // tab and leave this page stuck as the Docs tab's last-shown screen. So
  // with nothing underneath, the Docs list is swapped in instead.
  function goToDocsList() {
    if (navigation.getState().routes.length > 1) router.back();
    else router.replace("/docs");
  }

  if (!sys) {
    return (
      <View className="flex-1 bg-[#F5F8F0] items-center justify-center">
        <Text className="text-stone-400 text-[13px]">System not found.</Text>
      </View>
    );
  }

  return (
    <SystemDocsScreen
      title={systemShortName(sys)}
      documents={documents.filter((d) => d.systemId === sys.id)}
      initialDocId={typeof doc === "string" ? doc : undefined}
      onBack={goToDocsList}
      onEdit={(d) => router.push(`/docs/${d.id}/edit`)}
      onDelete={deleteDocument}
    />
  );
}
