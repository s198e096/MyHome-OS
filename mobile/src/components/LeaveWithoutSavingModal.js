import { Modal, View, Text, Pressable } from "react-native";
import { PRIMARY } from "../lib/constants.js";

// "Continue without saving?" - asked when Back is pressed on a form that has
// unsaved changes (see lib/use-leave-guard.js). Yes leaves and drops the
// changes; No stays on the form. No is the filled button because it is the
// safe one: nothing is lost by choosing it.
export default function LeaveWithoutSavingModal({ visible, onYes, onNo }) {
  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onNo}>
      <View className="flex-1 items-center justify-center px-6" style={{ backgroundColor: "rgba(0,0,0,0.45)" }}>
        <View className="w-full rounded-xl bg-white p-4" style={{ borderWidth: 1, borderColor: "#E0E8D3", maxWidth: 380 }}>
          <Text className="text-[15px] font-semibold text-stone-900 mb-1.5">Continue without saving?</Text>
          <Text className="text-[12.5px] text-stone-500 mb-4" style={{ lineHeight: 18 }}>
            You have changes that haven&apos;t been saved. If you continue, they&apos;ll be lost.
          </Text>
          <View className="flex-row gap-2">
            <Pressable
              onPress={onYes}
              accessibilityRole="button"
              className="flex-1 py-2.5 rounded-lg items-center active:opacity-60"
              style={{ borderWidth: 1, borderColor: "#E0E8D3" }}
            >
              <Text className="text-[13.5px] font-semibold text-stone-700">Yes</Text>
            </Pressable>
            <Pressable
              onPress={onNo}
              accessibilityRole="button"
              className="flex-1 py-2.5 rounded-lg items-center active:opacity-60"
              style={{ backgroundColor: PRIMARY }}
            >
              <Text className="text-[13.5px] font-semibold text-white">No</Text>
            </Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}
