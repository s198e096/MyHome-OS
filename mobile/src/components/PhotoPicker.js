import CompactPhotoPicker from "./CompactPhotoPicker.js";

// A single photo slot, built on CompactPhotoPicker (capped at one photo) -
// `photoUrl`/`onChange(url)` take a plain string instead of an array, since
// most callers only ever track one photo and already hold it that way.
export default function PhotoPicker({ photoUrl, onChange }) {
  return (
    <CompactPhotoPicker
      photoUrls={photoUrl ? [photoUrl] : []}
      onChange={(urls) => onChange(urls[urls.length - 1] || "")}
      max={1}
    />
  );
}
