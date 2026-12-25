import { PRIMARY } from "../lib/constants.js";

// The user's chosen avatar: a photo they uploaded, or their initial on a
// solid background by default.
export default function Avatar({ profile, size = 64 }) {
  if (profile.avatarType === "photo" && profile.avatarPhotoUrl) {
    return <img src={profile.avatarPhotoUrl} alt="" className="rounded-full object-cover" style={{ width: size, height: size }} />;
  }
  return (
    <div className="rounded-full flex items-center justify-center" style={{ width: size, height: size, background: PRIMARY }}>
      <span style={{ color: "white", fontSize: size * 0.37, fontWeight: 700 }}>{(profile.name || "?").charAt(0).toUpperCase()}</span>
    </div>
  );
}
