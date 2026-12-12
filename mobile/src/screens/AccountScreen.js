import { useState } from "react";
import { View, Text, Pressable, ScrollView, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronRight } from "lucide-react-native";
import { PRIMARY, STATUS_COLOR, AVATAR_TYPES } from "../lib/constants.js";
import TutorialTip from "../components/TutorialTip.js";
import Avatar from "../components/Avatar.js";

const AVATAR_LABEL = { initials: "Initials", man: "Man", woman: "Woman" };

const CATEGORIES = [
  { key: "details", label: "Account Details" },
  { key: "house", label: "House Details" },
  { key: "plan", label: "Plan & Membership" },
  { key: "notifications", label: "Notifications" },
];

export default function AccountScreen({
  profile, onOpenDetails, onOpenHouseDetails, onManagePlan, onOpenNotifications, onSignOut, onDeleteAccount, onChangeAvatar, tutorial,
}) {
  const insets = useSafeAreaInsets();
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const avatarType = profile.avatarType || "initials";

  function selectAvatarType(type) {
    setAvatarPickerOpen(false);
    onChangeAvatar(type);
  }

  const handlers = { details: onOpenDetails, house: onOpenHouseDetails, plan: onManagePlan, notifications: onOpenNotifications };

  return (
    <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
      <Text className="text-[17px] font-semibold text-stone-900 mb-4">Account</Text>

      <View className="items-center mb-5">
        <Pressable onPress={() => setAvatarPickerOpen(true)} accessibilityLabel="Change avatar" className="mb-2 active:opacity-60">
          <Avatar profile={profile} size={64} />
        </Pressable>
        <Text className="text-[15px] font-semibold text-stone-900">{profile.name}</Text>
        <Text className="text-[12.5px] text-stone-400">{profile.email}</Text>
      </View>

      <Modal transparent visible={avatarPickerOpen} animationType="fade" onRequestClose={() => setAvatarPickerOpen(false)}>
        <Pressable
          onPress={() => setAvatarPickerOpen(false)}
          style={{ flex: 1, backgroundColor: "rgba(22,36,15,0.35)", alignItems: "center", justifyContent: "center", padding: 28 }}
        >
          <Pressable
            onPress={() => {}}
            className="bg-white rounded-2xl p-4"
            style={{ width: "100%", maxWidth: 340, shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 20, shadowOffset: { width: 0, height: 8 }, elevation: 10 }}
          >
            <Text className="text-[15px] font-semibold text-stone-900 mb-3">Choose an avatar</Text>
            <View className="flex-row justify-center gap-4">
              {AVATAR_TYPES.map(({ key }) => {
                const selected = key === avatarType;
                return (
                  <Pressable key={key} onPress={() => selectAvatarType(key)} className="items-center gap-1.5 active:opacity-60">
                    <View
                      className="rounded-full items-center justify-center"
                      style={{ width: 56, height: 56, borderWidth: selected ? 3 : 0, borderColor: PRIMARY }}
                    >
                      <Avatar profile={{ ...profile, avatarType: key }} size={selected ? 50 : 56} />
                    </View>
                    <Text className="text-[11.5px]" style={{ color: selected ? PRIMARY : "#78716c", fontWeight: selected ? "700" : "400" }}>
                      {AVATAR_LABEL[key]}
                    </Text>
                  </Pressable>
                );
              })}
            </View>
          </Pressable>
        </Pressable>
      </Modal>

      <View className="rounded-xl bg-white px-3 mb-4" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
        {CATEGORIES.map(({ key, label }, i) => (
          <Pressable
            key={key}
            onPress={handlers[key]}
            className="flex-row items-center justify-between py-3 active:opacity-60"
            style={{ borderBottomWidth: i < CATEGORIES.length - 1 ? 1 : 0, borderBottomColor: "#E7EEDB" }}
          >
            <Text className="text-[13.5px] text-stone-800">{label}</Text>
            <ChevronRight size={15} color="#B8B4A8" />
          </Pressable>
        ))}
      </View>

      {!!tutorial && (
        <TutorialTip
          step={tutorial.step}
          total={tutorial.total}
          text="Manage your account, house details, and plan here — and generate a Home Sale or Insurance Inventory PDF report anytime under Notifications."
          onNext={tutorial.next}
          onSkip={tutorial.skip}
          className="mb-4"
        />
      )}

      <Pressable onPress={onSignOut} className="w-full py-2.5 rounded-lg items-center mb-2 active:opacity-60" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
        <Text className="text-[13.5px] font-semibold" style={{ color: STATUS_COLOR.red }}>Sign out</Text>
      </Pressable>

      {/* Deliberately quiet: leads to a screen that explains what is lost and
          asks for a typed confirmation, so there's no accidental path to it. */}
      <Pressable onPress={onDeleteAccount} hitSlop={6} className="w-full py-2.5 items-center mb-6 active:opacity-60">
        <Text className="text-[12.5px]" style={{ color: "#9C978C" }}>Delete account</Text>
      </Pressable>
    </ScrollView>
  );
}
