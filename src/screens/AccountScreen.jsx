import { useState } from "react";
import { ChevronRight, Camera, Upload } from "lucide-react";
import { STATUS_COLOR } from "../lib/constants.js";
import { uploadPhoto } from "../lib/db.js";
import Avatar from "../components/Avatar.jsx";

const CATEGORIES = [
  { key: "details", label: "Account Details" },
  { key: "house", label: "House Details" },
  { key: "plan", label: "Plan & Membership" },
  { key: "support", label: "Support" },
];

export default function AccountScreen({ profile, onOpenDetails, onOpenHouseDetails, onManagePlan, onOpenSupport, onSignOut, onDeleteAccount, onChangeAvatar }) {
  const [avatarPickerOpen, setAvatarPickerOpen] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const hasPhoto = profile.avatarType === "photo" && !!profile.avatarPhotoUrl;

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setError("");
    setUploading(true);
    try {
      const url = await uploadPhoto(file);
      setAvatarPickerOpen(false);
      await onChangeAvatar({ avatarType: "photo", avatarPhotoUrl: url });
    } catch {
      setError("Couldn't upload photo. Try again.");
    } finally {
      setUploading(false);
    }
  }

  function useInitials() {
    setAvatarPickerOpen(false);
    onChangeAvatar({ avatarType: "initials" });
  }

  const handlers = { details: onOpenDetails, house: onOpenHouseDetails, plan: onManagePlan, support: onOpenSupport };

  return (
    <div className="binder-page">
      <div className="binder-page-title">Account</div>

      <div className="binder-section" style={{ display: "flex", alignItems: "center", gap: 16 }}>
        <button onClick={() => setAvatarPickerOpen(true)} aria-label="Change avatar">
          <Avatar profile={profile} size={64} />
        </button>
        <div>
          <div className="text-[17px] font-semibold text-stone-900">{profile.name}</div>
          <div className="text-[13.5px]" style={{ color: "#78716C" }}>{profile.email}</div>
        </div>
      </div>

      {avatarPickerOpen && (
        <div
          className="fixed inset-0 flex items-center justify-center px-7"
          style={{ background: "rgba(22,36,15,0.35)", zIndex: 50 }}
          onClick={() => setAvatarPickerOpen(false)}
        >
          <div className="bg-white rounded-2xl p-4 w-full" style={{ maxWidth: 340 }} onClick={(e) => e.stopPropagation()}>
            <div className="text-[17px] font-semibold text-stone-900 mb-3">Change avatar</div>
            <div className="flex items-center justify-center mb-4">
              <Avatar profile={profile} size={72} />
            </div>
            {error && <div className="text-[13.5px] mb-2 text-center" style={{ color: STATUS_COLOR.red }}>{error}</div>}
            <div className="flex flex-col gap-2">
              <label
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-lg cursor-pointer text-[15px] font-semibold text-stone-700"
                style={{ border: "1px solid #D8D5CB", opacity: uploading ? 0.6 : 1 }}
              >
                <Camera size={15} color="#5F5B50" />
                {uploading ? "Uploading..." : "Take a photo"}
                <input type="file" accept="image/*" capture="environment" onChange={handleFile} disabled={uploading} className="hidden" />
              </label>
              <label
                className="flex items-center justify-center gap-1.5 py-2.5 rounded-lg cursor-pointer text-[15px] font-semibold text-stone-700"
                style={{ border: "1px solid #D8D5CB", opacity: uploading ? 0.6 : 1 }}
              >
                <Upload size={15} color="#5F5B50" />
                {uploading ? "Uploading..." : "Choose from library"}
                <input type="file" accept="image/*" onChange={handleFile} disabled={uploading} className="hidden" />
              </label>
              {hasPhoto && (
                <button onClick={useInitials} disabled={uploading} className="py-2 text-center text-[14.5px]" style={{ color: "#9C978C" }}>
                  Use initials instead
                </button>
              )}
            </div>
          </div>
        </div>
      )}

      <div className="binder-section">
        <span className="binder-tab binder-tab-account">Account</span>
        <div className="binder-list">
          {CATEGORIES.map(({ key, label }) => (
            <button key={key} onClick={handlers[key]} className="binder-row binder-row-button">
              <div className="binder-row-body">
                <div className="binder-row-title">{label}</div>
              </div>
              <ChevronRight size={15} color="#B8B4A8" />
            </button>
          ))}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 10, maxWidth: 320 }}>
        <button
          onClick={onSignOut}
          className="w-full py-2.5 rounded-lg text-[15.5px] font-semibold"
          style={{ border: "1px solid #E0E8D3", color: STATUS_COLOR.red, background: "#fff" }}
        >
          Sign out
        </button>

        {/* Deliberately quiet: leads to a screen that explains what is lost and
            asks for a typed confirmation, so there's no accidental path to it. */}
        <button onClick={onDeleteAccount} className="w-full py-2 text-center text-[14.5px]" style={{ color: "#625D56" }}>
          Delete account
        </button>
      </div>
    </div>
  );
}
