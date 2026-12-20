import { View, Text } from "react-native";
import CompactPhotoPicker from "./CompactPhotoPicker.js";

// Lets the user attach one or more photos under a single label - e.g. a
// multi-page receipt or warranty certificate. A thin wrapper over
// CompactPhotoPicker so callers that track an optional heading don't need
// to render it themselves. `max`, when given, stops the picker offering
// more once that many are added.
export default function MultiPhotoPicker({ label, photoUrls, onChange, max }) {
  return (
    <View className="mb-3">
      {label && <Text className="text-[11px] text-stone-500 mb-1">{label}</Text>}
      <CompactPhotoPicker photoUrls={photoUrls} onChange={onChange} max={max} />
    </View>
  );
}
