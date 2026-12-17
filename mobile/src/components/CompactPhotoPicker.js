import { View, Text, Pressable, Image, Alert, ActivityIndicator } from "react-native";
import { Plus, X } from "lucide-react-native";
import { STATUS_COLOR } from "../lib/constants.js";
import { usePhotoUpload } from "../lib/use-photo-upload.js";

const SIZE = 64;

// A compact row of small square thumbnails for attaching a few quick photos
// (e.g. screenshots on a bug report) - unlike MultiPhotoPicker (full-width
// cards meant for receipts/labels that need closer inspection), each photo
// here is just a thumbnail with its own remove (X) badge, wrapping into a
// grid, plus one "+" tile at the end that offers Camera/Library in a single
// tap. `max`, when given, hides the "+" tile once reached.
export default function CompactPhotoPicker({ photoUrls, onChange, max }) {
  const full = max != null && photoUrls.length >= max;
  const { uploading, error, takePhoto, choosePhoto } = usePhotoUpload((url) => onChange([...photoUrls, url]));

  function addPhoto() {
    Alert.alert("Add a photo", undefined, [
      { text: "Take Photo", onPress: takePhoto },
      { text: "Choose from Library", onPress: choosePhoto },
      { text: "Cancel", style: "cancel" },
    ]);
  }

  function removePhoto(index) {
    onChange(photoUrls.filter((_, i) => i !== index));
  }

  return (
    <View>
      <View className="flex-row flex-wrap gap-2">
        {photoUrls.map((url, i) => (
          <View key={`${url}-${i}`} style={{ width: SIZE, height: SIZE, borderRadius: 10, overflow: "hidden" }}>
            <Image source={{ uri: url }} style={{ width: "100%", height: "100%" }} resizeMode="cover" />
            <Pressable
              onPress={() => removePhoto(i)}
              hitSlop={6}
              accessibilityRole="button"
              accessibilityLabel="Remove photo"
              className="items-center justify-center active:opacity-70"
              style={{ position: "absolute", top: 3, right: 3, width: 18, height: 18, borderRadius: 9, backgroundColor: "rgba(0,0,0,0.6)" }}
            >
              <X size={11} color="white" />
            </Pressable>
          </View>
        ))}
        {!full && (
          <Pressable
            onPress={addPhoto}
            disabled={uploading}
            accessibilityRole="button"
            accessibilityLabel="Add a photo"
            className="items-center justify-center active:opacity-60"
            style={{ width: SIZE, height: SIZE, borderRadius: 10, borderWidth: 1.5, borderColor: "#D8D5CB", borderStyle: "dashed", backgroundColor: "#F5F8F0" }}
          >
            {uploading ? <ActivityIndicator size="small" color="#5F5B50" /> : <Plus size={20} color="#5F5B50" />}
          </Pressable>
        )}
      </View>
      {!!error && <Text className="text-[11px] mt-1.5" style={{ color: STATUS_COLOR.red }}>{error}</Text>}
    </View>
  );
}
