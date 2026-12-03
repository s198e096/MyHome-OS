import { useRouter } from "expo-router";
import { useAppData } from "../../../lib/app-data-context.js";
import ItemFormScreen from "../../../screens/ItemFormScreen.js";

export default function NewExpense() {
  const router = useRouter();
  const { systems, addExpense, addDocument } = useAppData();

  return (
    <ItemFormScreen
      kind="expense"
      item={null}
      systems={systems}
      onBack={() => router.back()}
      // Logging an expense always lands on the Costs page. A plain back() only
      // got there when the Costs tab happened to already be underneath (e.g.
      // from its own + button); from Home's "Report an expense" it could stay
      // put or drop back to Home instead.
      onSaved={() => router.dismissTo("/costs")}
      onAddExpense={addExpense}
      onAddDocument={addDocument}
    />
  );
}
