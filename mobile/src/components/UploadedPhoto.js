import { useState } from "react";
import { View, Text, Pressable, Image, ActivityIndicator } from "react-native";
import { Camera, Upload, Trash2, RefreshCw, X } from "lucide-react-native";
import { STATUS_COLOR } from "../lib/constants.js";
import { usePhotoUpload } from "../lib/use-photo-upload.js";

// A photo that has been uploaded, and what happens when it is tapped - the same
// everywhere a photo can be added (PhotoPicker and MultiPhotoPicker both show
// their photos with this): the photo greys out, a dismiss (X) button appears
// top-right, and "Delete" and "Replace" pills sit in the middle. Replace swaps
// those two for "Camera" and "Upload" to pick the new photo.
//
// `onDelete()` takes the photo away; `onReplace(url)` is given the new photo's
// link once it has uploaded.
export default function UploadedPhoto({ url, height = 140, onDelete, onReplace }) {
  const [open, setOpen] = useState(false);
  const [replacing, setReplacing] = useState(false);

  function close() {
    setOpen(false);
    setReplacing(false);
  }

  const { uploading, error, takePhoto, choosePhoto } = usePhotoUpload((newUrl) => {
    close();
    onReplace(newUrl);
  });

  const covered = open || uploading;

  return (
    <View style={{ width: "100%" }}>
      <View style={{ position: "relative", borderRadius: 8, overflow: "hidden" }}>
        <Pressable
          onPress={() => setOpen(true)}
          disabled={covered}
          accessibilityRole="button"
          accessibilityLabel="Photo options"
          className="active:opacity-80"
        >
          <Image source={{ uri: url }} style={{ width: "100%", height }} resizeMode="cover" />
        </Pressable>

        {covered && (
          <View
            style={{
              position: "absolute", top: 0, right: 0, bottom: 0, left: 0,
              backgroundColor: "rgba(60,60,56,0.62)", alignItems: "center", justifyContent: "center",
            }}
          >
            {uploading ? (
              <View className="items-center gap-1.5">
                <ActivityIndicator color="white" />
                <Text className="text-[12px] text-white">Uploading...</Text>
              </View>
            ) : (
              <>
                <View className="flex-row gap-2">
                  {replacing ? (
                    <>
                      <Pill icon={Camera} label="Camera" onPress={takePhoto} />
                      <Pill icon={Upload} label="Upload" onPress={choosePhoto} />
                    </>
                  ) : (
                    <>
                      <Pill icon={Trash2} label="Delete" color={STATUS_COLOR.red} onPress={onDelete} />
                      <Pill icon={RefreshCw} label="Replace" onPress={() => setReplacing(true)} />
                    </>
                  )}
                </View>
                <Pressable
                  onPress={close}
                  hitSlop={8}
                  accessibilityRole="button"
                  accessibilityLabel="Close photo options"
                  className="items-center justify-center rounded-full active:opacity-60"
                  style={{ position: "absolute", top: 6, right: 6, width: 28, height: 28, backgroundColor: "white" }}
                >
                  <X size={16} color="#3F3B33" />
                </Pressable>
              </>
            )}
          </View>
        )}
      </View>
      {!!error && <Text className="text-[11px] mt-1.5 text-center" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
    </View>
  );
}

function Pill({ icon: Icon, label, onPress, color = "#3F3B33" }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      className="flex-row items-center gap-1.5 px-3 py-1.5 rounded-full active:opacity-60"
      style={{ backgroundColor: "white" }}
    >
      <Icon size={14} color={color} />
      <Text className="text-[12.5px] font-semibold" style={{ color }}>{label}</Text>
    </Pressable>
  );
}
