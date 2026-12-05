import { View, Text } from "react-native";
import PhotoPicker from "./PhotoPicker.js";
import UploadedPhoto from "./UploadedPhoto.js";

// Lets the user attach one or more photos under a single label — e.g. a
// multi-page receipt or warranty certificate. Each already-added page shows
// as a thumbnail you can tap to delete or replace (UploadedPhoto, the same as a
// single photo); the PhotoPicker below is always empty, so tapping it adds
// another page rather than replacing the last one.
// `max`, when given, stops the picker offering more once that many are added.
export default function MultiPhotoPicker({ label, photoUrls, onChange, max }) {
  const full = max != null && photoUrls.length >= max;

  function addPhoto(url) {
    onChange([...photoUrls, url]);
  }

  function removePhoto(index) {
    onChange(photoUrls.filter((_, i) => i !== index));
  }

  function replacePhoto(index, url) {
    onChange(photoUrls.map((existing, i) => (i === index ? url : existing)));
  }

  return (
    <View>
      {label && <Text className="text-[11px] text-stone-500 mb-1">{label}</Text>}
      {photoUrls.map((url, i) => (
        <View key={`${url}-${i}`} className="mb-2">
          <UploadedPhoto url={url} height={100} onDelete={() => removePhoto(i)} onReplace={(newUrl) => replacePhoto(i, newUrl)} />
        </View>
      ))}
      {full ? (
        <Text className="text-[11.5px] text-stone-400 mb-3">That&apos;s the most photos that can be added here ({max}).</Text>
      ) : (
        <PhotoPicker photoUrl="" onChange={addPhoto} prompt={photoUrls.length > 0 ? "Add another photo" : undefined} />
      )}
    </View>
  );
}
