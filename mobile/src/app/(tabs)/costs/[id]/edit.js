import { useLocalSearchParams, useRouter } from "expo-router";
import { View, Text } from "react-native";
import { useAppData } from "../../../../lib/app-data-context.js";
import ItemFormScreen from "../../../../screens/ItemFormScreen.js";

export default function EditExpense() {
  const { id } = useLocalSearchParams();
  const router = useRouter();
  const { systems, expenses, documents, updateExpense, deleteExpense, addDocument, updateDocument, deleteDocument } = useAppData();
  const expense = expenses.find((e) => e.id === id);
  // Its receipt photo, if one was saved with it (see ItemFormScreen).
  const receiptDocument = documents.find((d) => d.expenseId === id) || null;

  if (!expense) {
    return (
      <View className="flex-1 bg-[#F5F8F0] items-center justify-center">
        <Text className="text-stone-400 text-[13px]">Expense not found.</Text>
      </View>
    );
  }

  return (
    <ItemFormScreen
      kind="expense"
      item={expense}
      systems={systems}
      onBack={() => router.back()}
      onUpdateExpense={updateExpense}
      onAddDocument={addDocument}
      receiptDocument={receiptDocument}
      onUpdateDocument={updateDocument}
      onDeleteDocument={deleteDocument}
      // The form already steps back as soon as Delete is confirmed, so this
      // must not navigate as well (a second back skips the expense log).
      onDeleteExpense={deleteExpense}
    />
  );
}
