import { View, Text, Pressable } from "react-native";
import { ChevronRight } from "lucide-react-native";
import { PRIMARY } from "../lib/constants.js";

// `chevron` adds the small arrow that marks a row as one that opens something.
export default function LedgerRow({ label, sub, value, valueColor, onPress, chevron }) {
  const Wrapper = onPress ? Pressable : View;
  return (
    <Wrapper onPress={onPress} className="flex-row items-baseline justify-between py-2.5" style={{ borderBottomWidth: 1, borderBottomColor: "#E7EEDB" }}>
      <View className="flex-1 min-w-0">
        <Text className="text-[13.5px] text-stone-800" numberOfLines={1}>{label}</Text>
        {sub && <Text className="text-[11.5px] text-stone-400">{sub}</Text>}
      </View>
      <Text className="text-[13.5px] pl-2" style={{ color: valueColor || PRIMARY, fontWeight: "600" }}>
        {value}
      </Text>
      {!!chevron && <ChevronRight size={15} color="#B8B4A8" style={{ alignSelf: "center", marginLeft: 4 }} />}
    </Wrapper>
  );
}
