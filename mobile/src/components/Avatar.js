import { View, Text, Image } from "react-native";
import { PRIMARY } from "../lib/constants.js";

// The user's chosen avatar: a photo they uploaded, or their initial on a
// solid background by default.
export default function Avatar({ profile, size = 64 }) {
  if (profile.avatarType === "photo" && profile.avatarPhotoUrl) {
    return <Image source={{ uri: profile.avatarPhotoUrl }} style={{ width: size, height: size, borderRadius: size / 2 }} />;
  }
  return (
    <View className="rounded-full items-center justify-center" style={{ width: size, height: size, backgroundColor: PRIMARY }}>
      <Text style={{ color: "white", fontSize: size * 0.37, fontWeight: "700" }}>{profile.name.charAt(0).toUpperCase()}</Text>
    </View>
  );
}
