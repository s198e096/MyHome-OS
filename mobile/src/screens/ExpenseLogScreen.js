import { View, Text, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { X } from "lucide-react-native";
import { systemName, systemShortName } from "../lib/constants.js";
import { CURRENT_YEAR, money, yearOf, groupExpensesByYear } from "../lib/forecast.js";
import { fmtDate, fmtMonthDay } from "../lib/reports/format.js";
import BackButton from "../components/BackButton.js";
import LedgerRow from "../components/LedgerRow.js";

// "Oct 5" for this year's expenses, "Oct 5, 2025" for older ones (dates can be
// backdated, so the year matters once an entry isn't from this year).
const dateLabel = (date) => (yearOf(date) === CURRENT_YEAR ? fmtMonthDay(date) : fmtDate(date));

// Reached by tapping the "Expense log" row on the Costs tab, or a slice of
// one of its pie charts — the full list lives on its own page so the Costs
// tab itself stays focused on the outlook and charts rather than a long
// scroll of every expense. Expenses from more than one year are split into a
// section per year (newest first, each headed by its year and total). A chart
// slice narrows the list to that system (and year); the filter shows as a
// clearable chip up top.
export default function ExpenseLogScreen({ expenses, systemById, filterSystemId, filterYear, onBack, onEdit, onClearFilter }) {
  const insets = useSafeAreaInsets();
  const hasFilter = !!filterSystemId || filterYear != null;
  const filtered = expenses.filter((e) => {
    if (filterSystemId) {
      const key = e.systemId || "general";
      if (key !== filterSystemId) return false;
    }
    if (filterYear != null && yearOf(e.date) !== filterYear) return false;
    return true;
  });
  const groups = groupExpensesByYear(filtered);
  const byYear = groups.length > 1;
  const filterLabel = [
    filterSystemId === "general" ? "General" : filterSystemId ? systemShortName(systemById(filterSystemId)) : null,
    filterYear != null ? String(filterYear) : null,
  ]
    .filter(Boolean)
    .join(" · ");

  return (
    <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
      <BackButton onPress={onBack} className="mb-3" />
      <Text className="text-[17px] font-semibold text-stone-900 mb-3">Expense log</Text>

      {hasFilter && (
        <Pressable
          onPress={onClearFilter}
          className="flex-row items-center gap-1.5 self-start rounded-full px-3 py-1.5 mb-3 active:opacity-60"
          style={{ backgroundColor: "white", borderWidth: 1, borderColor: "#E0E8D3" }}
        >
          <Text className="text-[12.5px] font-semibold text-stone-700">{filterLabel}</Text>
          <X size={13} color="#78716c" />
        </Pressable>
      )}

      {filtered.length === 0 && (
        <View className="rounded-xl bg-white px-3 mb-6" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
          <Text className="py-3 text-[13px] text-stone-400">
            {expenses.length === 0 ? "No expenses logged yet." : "No expenses match this filter."}
          </Text>
        </View>
      )}
      {groups.map((group, i) => (
        <View key={group.year ?? "undated"} className={i === groups.length - 1 ? "mb-6" : "mb-4"}>
          {byYear && (
            <View className="flex-row items-baseline justify-between mb-1.5 px-1">
              <Text className="text-[14px] font-semibold text-stone-800">{group.year ?? "No date"}</Text>
              <Text className="text-[11.5px] text-stone-400">
                {money(group.total)} · {group.entries.length} entr{group.entries.length === 1 ? "y" : "ies"}
              </Text>
            </View>
          )}
          <View className="rounded-xl bg-white px-3" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
            {group.entries.map((e) => {
              const sys = systemById(e.systemId);
              // Under a year heading the year is already said.
              const when = byYear ? fmtMonthDay(e.date) : dateLabel(e.date);
              return (
                <LedgerRow
                  key={e.id}
                  label={e.note}
                  sub={`${e.category}${sys ? " · " + systemName(sys) : ""} · ${when}${e.vendor ? " · " + e.vendor : ""}`}
                  value={money(e.amount)}
                  onPress={() => onEdit(e)}
                />
              );
            })}
          </View>
        </View>
      ))}
    </ScrollView>
  );
}
