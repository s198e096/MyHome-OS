import { useEffect, useState } from "react";
import { View, Text, Pressable, Modal, Animated, ScrollView } from "react-native";
import { ChevronRight, X } from "lucide-react-native";
import { PRIMARY } from "../lib/constants.js";

// Centered, animated menu whose options are real tappable cards (icon tile,
// label, optional description, chevron) rather than plain text rows.
// Each action: { value, label, description?, icon?: LucideIcon, disabled? }
export default function ActionMenuModal({ visible, title, actions, onSelect, onClose }) {
  const [anim] = useState(() => new Animated.Value(0));

  useEffect(() => {
    if (visible) {
      anim.setValue(0);
      Animated.spring(anim, { toValue: 1, useNativeDriver: true, friction: 9, tension: 80 }).start();
    }
  }, [visible, anim]);

  return (
    <Modal transparent animationType="fade" visible={visible} onRequestClose={onClose}>
      <Pressable
        onPress={onClose}
        style={{ flex: 1, backgroundColor: "rgba(22,36,15,0.35)", alignItems: "center", justifyContent: "center", padding: 24 }}
      >
        <Animated.View
          style={{
            width: "100%",
            maxWidth: 360,
            opacity: anim,
            transform: [{ scale: anim.interpolate({ inputRange: [0, 1], outputRange: [0.92, 1] }) }],
          }}
        >
          <Pressable
            onPress={() => {}}
            className="bg-white rounded-3xl p-4"
            style={{ shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 24, shadowOffset: { width: 0, height: 10 }, elevation: 12 }}
          >
            <View className="flex-row items-center justify-between mb-3 px-1">
              <Text className="text-[17px] font-bold" style={{ color: PRIMARY }}>{title}</Text>
              <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close" className="active:opacity-60">
                <X size={20} color="#78716c" />
              </Pressable>
            </View>
            <ScrollView style={{ maxHeight: 460 }} showsVerticalScrollIndicator={false}>
              {actions.map((a) => {
                const Icon = a.icon;
                return (
                  <Pressable
                    key={a.value}
                    onPress={() => onSelect(a.value)}
                    accessibilityRole="button"
                    accessibilityLabel={a.label}
                    className="flex-row items-center gap-3 rounded-2xl px-3 py-3 mb-2 active:opacity-60"
                    style={{ backgroundColor: "#F5F8F0", borderWidth: 1, borderColor: "#E0E8D3", opacity: a.disabled ? 0.6 : 1 }}
                  >
                    {Icon && (
                      <View className="rounded-xl items-center justify-center" style={{ width: 38, height: 38, backgroundColor: "#fff" }}>
                        <Icon size={20} color={PRIMARY} />
                      </View>
                    )}
                    <View className="flex-1 min-w-0">
                      <Text className="text-[14.5px] font-semibold text-stone-900">{a.label}</Text>
                      {!!a.description && <Text className="text-[12px] text-stone-500 mt-0.5">{a.description}</Text>}
                    </View>
                    <ChevronRight size={18} color="#a8a29e" />
                  </Pressable>
                );
              })}
            </ScrollView>
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}
