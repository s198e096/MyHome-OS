import { useState } from "react";
import { View, Text, Pressable, ScrollView, Modal } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ChevronRight, Camera, Upload } from "lucide-react-native";
import { STATUS_COLOR } from "../lib/constants.js";
import { usePhotoUpload } from "../lib/use-photo-upload.js";
import TutorialTip from "../components/TutorialTip.js";
import Avatar from "../components/Avatar.js";

const CATEGORIES = [
  { key: "details", label: "Account Details" },
  { key: "house", label: "House Details" },
  { key: "plan", label: "Plan & Membership" },
  { key: "notifications", label: "Notifications" },
  { key: "support", label: "Support" },
];

export default function AccountScreen({
  profile, onOpenDetails, onOpenHouseDetails, onManagePlan, onOpenNotifications, onOpenSupport, onSignOut, onDeleteAccount, onChangeAvatar, tutorial,
}) {
  const insets = useSafeAreaInsets();
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const hasPhoto = profile.avatarType === "photo" && !!profile.avatarPhotoUrl;
  const { uploading, error, takePhoto, choosePhoto } = usePhotoUpload((url) => {
    setAvatarPickerOpen(false);
    onChangeAvatar({ avatarType: "photo", avatarPhotoUrl: url });
  });

  function useInitials() {
    setAvatarPickerOpen(false);
    onChangeAvatar({ avatarType: "initials" });
  }

  const handlers = {
    details: onOpenDetails, house: onOpenHouseDetails, plan: onManagePlan, notifications: onOpenNotifications, support: onOpenSupport,
  };

  return (
    <ScrollView className="flex-1 bg-[#F5F8F0] px-4" style={{ paddingTop: insets.top + 20 }} showsVerticalScrollIndicator={false}>
      <Text className="text-[17px] font-semibold text-stone-900 mb-4">Account</Text>

      <View className="items-center mb-5">
        <Pressable onPress={() => setAvatarPickerOpen(true)} accessibilityLabel="Change avatar" className="mb-2 active:opacity-60">
          <Avatar profile={profile} size={64} />
        </Pressable>
        <Text className="text-[15px] font-semibold text-stone-900">{profile.name}</Text>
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
            <Text className="text-[15px] font-semibold text-stone-900 mb-3">Change avatar</Text>
            <View className="items-center mb-4">
              <Avatar profile={profile} size={72} />
            </View>
            {!!error && <Text className="text-[12px] mb-2 text-center" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
            <View className="gap-2">
              <Pressable
                onPress={takePhoto}
                disabled={uploading}
                className="flex-row items-center justify-center gap-1.5 py-2.5 rounded-lg active:opacity-60"
                style={{ borderWidth: 1, borderColor: "#D8D5CB", opacity: uploading ? 0.6 : undefined }}
              >
                <Camera size={15} color="#5F5B50" />
                <Text className="text-[13px] font-semibold text-stone-700">{uploading ? "Uploading..." : "Take a photo"}</Text>
              </Pressable>
              <Pressable
                onPress={choosePhoto}
                disabled={uploading}
                className="flex-row items-center justify-center gap-1.5 py-2.5 rounded-lg active:opacity-60"
                style={{ borderWidth: 1, borderColor: "#D8D5CB", opacity: uploading ? 0.6 : undefined }}
              >
                <Upload size={15} color="#5F5B50" />
                <Text className="text-[13px] font-semibold text-stone-700">{uploading ? "Uploading..." : "Choose from library"}</Text>
              </Pressable>
              {hasPhoto && (
                <Pressable onPress={useInitials} disabled={uploading} className="py-2 items-center active:opacity-60">
                  <Text className="text-[12.5px]" style={{ color: "#9C978C" }}>Use initials instead</Text>
                </Pressable>
              )}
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
          text="Manage your account, house details, and plan here."
          onNext={tutorial.next}
          onBack={tutorial.back}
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
