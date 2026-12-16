import { useState } from "react";
import { View, Text, Pressable } from "react-native";
import { Check, HelpCircle } from "lucide-react-native";
import { PRIMARY, ACCENT_YELLOW } from "../lib/constants.js";
import { systemTypeSet } from "../lib/system-types.js";

const fieldStyle = { borderWidth: 1, borderColor: "#E0E8D3" };

// A compact "which kind is it?" picker for the Add system form, for systems
// that have types in onboarding (HVAC, water heater, generator, solar, EV
// charger). Picking a type sets it as its own value, kept separate from the
// Brand field below (which stays for the actual manufacturer). "Not sure?"
// opens a short yes/no guide that ends by highlighting a suggested type -
// the same questions onboarding asks, inline.
export default function SystemTypePicker({ category, type, onPick }) {
  const set = systemTypeSet(category);
  const [guiding, setGuiding] = useState(false);
  const [node, setNode] = useState("start");
  const [history, setHistory] = useState([]);
  const [suggested, setSuggested] = useState(null);
  if (!set) return null;

  const current = set.tree[node];

  function reset() {
    setNode("start");
    setHistory([]);
    setSuggested(null);
  }

  function answer(yes) {
    const next = current[yes ? "yes" : "no"];
    if (set.tree[next]) {
      setHistory((h) => [...h, node]);
      setNode(next);
    } else {
      setSuggested(next);
      setGuiding(false);
    }
  }

  function back() {
    if (history.length === 0) return setGuiding(false);
    setNode(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  }

  return (
    <View className="rounded-xl bg-white p-3 mb-2" style={fieldStyle}>
      <Text className="text-[13px] font-semibold text-stone-800 mb-0.5">Type of {set.noun}</Text>
      <Text className="text-[11.5px] text-stone-500 mb-2">
        {suggested ? "Based on your answers, this looks like yours - tap to use it." : "Optional. Helps identify which kind this is."}
      </Text>

      {guiding ? (
        <View className="rounded-lg p-3 mb-1" style={{ backgroundColor: "#EAF1F8" }}>
          <Text className="text-[12.5px] mb-3" style={{ color: "#3B5169" }}>{current.text}</Text>
          <View className="flex-row gap-2">
            <Pressable onPress={() => answer(true)} className="flex-1 py-2 rounded-lg items-center active:opacity-60" style={{ backgroundColor: PRIMARY }}>
              <Text className="text-[13px] font-semibold text-white">Yes</Text>
            </Pressable>
            <Pressable onPress={() => answer(false)} className="flex-1 py-2 rounded-lg items-center bg-white active:opacity-60" style={fieldStyle}>
              <Text className="text-[13px] font-semibold text-stone-700">No</Text>
            </Pressable>
          </View>
          <Pressable onPress={back} className="mt-2 active:opacity-60">
            <Text className="text-[12px] text-stone-500">{history.length === 0 ? "Cancel" : "Back"}</Text>
          </Pressable>
        </View>
      ) : (
        <>
          {set.options.map((o) => {
            const selected = type === o.key;
            const isSuggested = suggested === o.key;
            return (
              <Pressable
                key={o.key}
                onPress={() => onPick(o.key)}
                className="flex-row items-center justify-between py-2 px-2.5 mb-1 rounded-lg active:opacity-60"
                style={{
                  backgroundColor: isSuggested && !selected ? ACCENT_YELLOW : selected ? "#F5F8F0" : "white",
                  borderWidth: selected || isSuggested ? 1.5 : 1,
                  borderColor: selected || isSuggested ? PRIMARY : "#E0E8D3",
                }}
              >
                <View className="flex-1">
                  <Text className={`text-[13px] text-stone-800 ${selected ? "font-semibold" : ""}`}>{o.label}</Text>
                  {!!o.hint && <Text className="text-[11px] text-stone-400">{o.hint}</Text>}
                </View>
                {selected && <Check size={15} color={PRIMARY} />}
              </Pressable>
            );
          })}
          <Pressable
            onPress={() => { reset(); setGuiding(true); }}
            className="flex-row items-center gap-1.5 mt-1 py-1 active:opacity-60"
          >
            <HelpCircle size={14} color={PRIMARY} />
            <Text className="text-[12.5px] font-semibold" style={{ color: PRIMARY }}>Not sure? Help me choose</Text>
          </Pressable>
        </>
      )}
    </View>
  );
}
