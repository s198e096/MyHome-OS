import { Text, Pressable } from "react-native";
import { ChevronRight } from "lucide-react-native";

// The "skip this step" counterpart to BackButton: the same bordered pill, text
// size/weight/colour and chevron size/colour, just with the chevron on the
// right (pointing the way it goes). Keeping the two visually identical is the
// point - onboarding used to mix pills, plain links and different greys.
// `className` lets callers position it (e.g. "self-center mt-3").
export default function SkipButton({ onPress, disabled, label = "Skip", className = "" }) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      hitSlop={8}
      className={`flex-row items-center gap-1 px-3 py-1.5 rounded-full bg-white active:opacity-60 ${className}`}
      style={{ borderWidth: 1, borderColor: "#E0E8D3", opacity: disabled ? 0.6 : undefined }}
    >
      <Text className="text-[13px] text-stone-500">{label}</Text>
      <ChevronRight size={16} color="#78716c" />
    </Pressable>
  );
}
