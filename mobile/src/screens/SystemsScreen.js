import { View, Text, Pressable, ScrollView } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Plus, ChevronRight } from "lucide-react-native";
import { PRIMARY, CATEGORY_META, FREE_SYSTEM_LIMIT, systemShortName, systemIcon } from "../lib/constants.js";
import { systemStatus } from "../lib/forecast.js";
import StatusDot from "../components/StatusDot.js";

export default function SystemsScreen({ systems, tasks, onSelect, onAdd, atLimit }) {
  const insets = useSafeAreaInsets();
  return (
    <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
      <View className="flex-row items-center justify-between mb-3">
        <Text className="text-[17px] font-semibold text-stone-900">Systems</Text>
        <Pressable onPress={onAdd} className="rounded-full p-1.5 active:opacity-60" style={{ backgroundColor: PRIMARY }}>
          <Plus size={16} color="white" />
        </Pressable>
      </View>

      {atLimit && (
        <View className="rounded-xl px-3 py-2 mb-3" style={{ backgroundColor: "#FAEEDA" }}>
          <Text className="text-[12px]" style={{ color: "#8A5A0F" }}>
            Free plan limit reached ({FREE_SYSTEM_LIMIT} systems). Tap + to upgrade for unlimited systems.
          </Text>
        </View>
      )}

      <View className="rounded-xl bg-white px-3 mb-6" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
        {systems.map((s, i) => {
          const meta = CATEGORY_META[s.category];
          const Icon = systemIcon(s);
          const status = systemStatus(s, tasks);
          return (
            <Pressable
              key={s.id}
              onPress={() => onSelect(s)}
              className="flex-row items-center justify-between py-3 active:opacity-60"
              style={{ borderBottomWidth: i < systems.length - 1 ? 1 : 0, borderBottomColor: "#E7EEDB" }}
            >
              <View className="flex-row items-center gap-3 flex-1 min-w-0">
                <View className="rounded-lg p-2 bg-[#F5F8F0]">
                  <Icon size={17} color="#5F5B50" />
                </View>
                <View className="flex-1 min-w-0">
                  <Text className="text-[13.5px] text-stone-800" numberOfLines={1}>{systemShortName(s)}</Text>
                  {/* The title already says what it is (and its brand), so the
                      line under it is just where it lives. An appliance's title
                      is only its own name, so that keeps the type in front. */}
                  <Text className="text-[11.5px] text-stone-400" numberOfLines={1}>
                    {[s.category === "appliance" ? meta.label : "", s.location].filter(Boolean).join(" · ")}
                  </Text>
                </View>
              </View>
              <View className="flex-row items-center gap-2 pl-2">
                <StatusDot status={status} />
                <ChevronRight size={15} color="#B8B4A8" />
              </View>
            </Pressable>
          );
        })}
      </View>
    </ScrollView>
  );
}
