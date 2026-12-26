import { useState } from "react";
import { Plus, X, Loader2 } from "lucide-react";
import { STATUS_COLOR } from "../lib/constants.js";
import { uploadPhoto } from "../lib/db.js";

const SIZE = 64;

// The app's photo-attachment widget: a compact row of small square
// thumbnails, each with its own remove (X) badge, wrapping into a grid, plus
// one "+" tile that opens the file picker (camera or library, depending on
// what the browser/OS offers for a plain file input). `max`, when given,
// hides the "+" tile once reached (pass 1 for a single-photo field).
export default function MultiPhotoPicker({ label, photoUrls, onChange, max }) {
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState("");
  const full = max != null && photoUrls.length >= max;

  async function handleFile(e) {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    setError("");
    setUploading(true);
    try {
      const url = await uploadPhoto(file);
      onChange([...photoUrls, url]);
    } catch {
      setError("Couldn't upload photo. Try again.");
    } finally {
      setUploading(false);
    }
  }

  function removePhoto(index) {
    onChange(photoUrls.filter((_, i) => i !== index));
  }

  return (
    <div className="mb-3">
      {label && <div className="text-[12.5px] text-stone-500 mb-1">{label}</div>}
      <div className="flex flex-wrap gap-2">
        {photoUrls.map((url, i) => (
          <div key={`${url}-${i}`} className="relative flex-shrink-0" style={{ width: SIZE, height: SIZE, borderRadius: 10, overflow: "hidden" }}>
            <img src={url} alt="" className="w-full h-full object-cover" />
            <button
              type="button"
              onClick={() => removePhoto(i)}
              aria-label="Remove photo"
              className="absolute flex items-center justify-center"
              style={{ top: 3, right: 3, width: 18, height: 18, borderRadius: 9, background: "rgba(0,0,0,0.6)" }}
            >
              <X size={11} color="white" />
            </button>
          </div>
        ))}
        {!full && (
          <label
            className="flex-shrink-0 flex items-center justify-center cursor-pointer"
            style={{ width: SIZE, height: SIZE, borderRadius: 10, border: "1.5px dashed #D8D5CB", background: "#F5F8F0", opacity: uploading ? 0.6 : 1 }}
          >
            {uploading ? <Loader2 size={18} className="animate-spin" color="#5F5B50" /> : <Plus size={20} color="#5F5B50" />}
            <input type="file" accept="image/*" onChange={handleFile} disabled={uploading} className="hidden" />
          </label>
        )}
      </div>
      {!!error && <div className="text-[12.5px] mt-1.5" style={{ color: STATUS_COLOR.red }}>{error}</div>}
    </div>
  );
}
