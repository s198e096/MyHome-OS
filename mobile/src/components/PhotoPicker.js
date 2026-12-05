import { View, Text, Pressable } from "react-native";
import { Camera, Upload, Image as ImageIcon } from "lucide-react-native";
import { STATUS_COLOR } from "../lib/constants.js";
import { usePhotoUpload } from "../lib/use-photo-upload.js";
import UploadedPhoto from "./UploadedPhoto.js";

// Adds one photo: Camera / Upload buttons while there is none, and once there
// is, the photo itself - tap it to delete or replace it (UploadedPhoto, the same
// everywhere). `onChange(url)` gets the new photo's link, or "" when it is
// deleted. `prompt` replaces the "Take a photo or upload one" line shown while
// no photo is picked.
export default function PhotoPicker({ photoUrl, onChange, prompt }) {
  const { uploading, error, takePhoto, choosePhoto } = usePhotoUpload(onChange);

  return (
    <View className="rounded-xl bg-white p-3 mb-3 items-center" style={{ borderWidth: 1, borderColor: "#E0E8D3" }}>
      {photoUrl ? (
        <UploadedPhoto url={photoUrl} onDelete={() => onChange("")} onReplace={onChange} />
      ) : (
        <>
          <ImageIcon size={28} color="#B9B4A6" />
          <Text className="text-[12px] text-stone-500 mt-2 mb-2">
            {uploading ? "Uploading..." : prompt || "Take a photo or upload one"}
          </Text>
          {!!error && <Text className="text-[11px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
          <View className="flex-row gap-2">
            <Pressable
              onPress={takePhoto}
              disabled={uploading}
              className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-lg active:opacity-60"
              style={{ borderWidth: 1, borderColor: "#D8D5CB" }}
            >
              <Camera size={14} color="#5F5B50" />
              <Text className="text-[12px] text-stone-600">Camera</Text>
            </Pressable>
            <Pressable
              onPress={choosePhoto}
              disabled={uploading}
              className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-lg active:opacity-60"
              style={{ borderWidth: 1, borderColor: "#D8D5CB" }}
            >
              <Upload size={14} color="#5F5B50" />
              <Text className="text-[12px] text-stone-600">Upload</Text>
            </Pressable>
          </View>
        </>
      )}
    </View>
  );
}
