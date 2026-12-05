import { useState } from "react";
import * as ImagePicker from "expo-image-picker";
import { uploadPhoto } from "./db.js";

// Taking a photo with the camera or choosing one from the library, then
// uploading it. `onUploaded(url)` gets the stored photo's link. Shared by every
// place a photo can be added or replaced (components/PhotoPicker.js and
// components/UploadedPhoto.js), so they all ask for permission, upload and
// report problems the same way.
export function usePhotoUpload(onUploaded) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");

  async function handleResult(result) {
    if (result.canceled) return;
    setUploading(true);
    try {
      const url = await uploadPhoto(result.assets[0]);
      onUploaded(url);
    } catch {
      setError("Couldn't upload photo. Try again.");
    } finally {
      setUploading(false);
    }
  }

  async function takePhoto() {
    setError("");
    const { status } = await ImagePicker.requestCameraPermissionsAsync();
    if (status !== "granted") {
      setError("Camera permission is required.");
      return;
    }
    const result = await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], quality: 0.8 });
    await handleResult(result);
  }

  async function choosePhoto() {
    setError("");
    const { status } = await ImagePicker.requestMediaLibraryPermissionsAsync();
    if (status !== "granted") {
      setError("Photo library permission is required.");
      return;
    }
    const result = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.8 });
    await handleResult(result);
  }

  return { uploading, error, takePhoto, choosePhoto };
}
