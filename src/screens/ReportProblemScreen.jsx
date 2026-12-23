import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { PRIMARY, CATEGORY_META, systemShortName, systemIcon } from "../lib/constants.js";
import { useLeaveGuard } from "../lib/use-leave-guard.jsx";

// Two steps: pick which system, then describe what's wrong. Submitting hands
// both off to the caller, which logs the problem against that system and
// opens the AI chat already primed with it.
export default function ReportProblemScreen({ systems, onBack, onSubmit }) {
  const [selected, setSelected] = useState(null);
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  // Leaving with a described problem that hasn't been sent asks first. (Going
  // back from the description to the system list keeps what was typed.)
  const { guard, dialog } = useLeaveGuard(description.trim() !== "");

  async function handleSubmit() {
    if (!description.trim() || submitting) return;
    setSubmitting(true);
    try {
      await onSubmit(selected, description.trim());
    } finally {
      setSubmitting(false);
    }
  }

  if (!selected) {
    return (
      <div>
        <button onClick={guard(onBack)} className="flex items-center gap-1 mb-3 text-[13px] text-stone-500">
          <ChevronLeft size={16} /> Home
        </button>
        <div className="text-[17px] font-semibold text-stone-900 mb-1">Report a problem</div>
        <div className="text-[12.5px] text-stone-500 mb-4">Which system is it?</div>

        <div className="rounded-xl bg-white px-3 mb-6" style={{ border: "1px solid #E0E8D3" }}>
          {systems.length === 0 && <div className="py-3 text-[13px] text-stone-400">No systems added yet.</div>}
          {systems.map((s, i) => {
            const meta = CATEGORY_META[s.category];
            const Icon = systemIcon(s);
            return (
              <button
                key={s.id}
                onClick={() => setSelected(s)}
                className="w-full flex items-center justify-between py-3 text-left"
                style={{ borderBottom: i < systems.length - 1 ? "1px solid #E7EEDB" : "none" }}
              >
                <div className="flex items-center gap-3 flex-1 min-w-0">
                  <div className="rounded-lg p-2 flex-shrink-0" style={{ background: "#F5F8F0" }}>
                    <Icon size={17} color="#5F5B50" />
                  </div>
                  <div className="flex-1 min-w-0">
                    <div className="text-[13.5px] text-stone-800 truncate">{systemShortName(s)}</div>
                    <div className="text-[11.5px] text-stone-400 truncate">{meta.label}{s.location ? ` · ${s.location}` : ""}</div>
                  </div>
                </div>
                <ChevronRight size={15} color="#B8B4A8" className="flex-shrink-0" />
              </button>
            );
          })}
        </div>
        {dialog}
      </div>
    );
  }

  const Icon = systemIcon(selected);
  return (
    <div>
      <button onClick={() => setSelected(null)} className="flex items-center gap-1 mb-3 text-[13px] text-stone-500">
        <ChevronLeft size={16} /> Back
      </button>
      <div className="text-[17px] font-semibold text-stone-900 mb-4">Report a problem</div>

      <div className="flex items-center gap-3 rounded-xl bg-white p-3 mb-4" style={{ border: "1px solid #E0E8D3" }}>
        <div className="rounded-lg p-2 flex-shrink-0" style={{ background: "#F5F8F0" }}>
          <Icon size={17} color="#5F5B50" />
        </div>
        <div className="text-[13.5px] font-semibold text-stone-800 truncate">{systemShortName(selected)}</div>
      </div>

      <div className="text-[11px] text-stone-500 mb-1">What&apos;s wrong?</div>
      <textarea
        value={description}
        onChange={(e) => setDescription(e.target.value)}
        placeholder="Describe the problem..."
        rows={5}
        className="w-full mb-4 px-3 py-2.5 rounded-lg text-[13.5px]"
        style={{ border: "1px solid #E0E8D3", minHeight: 110, resize: "vertical" }}
      />

      <button
        onClick={handleSubmit}
        disabled={!description.trim() || submitting}
        className="w-full py-3 rounded-lg text-center text-white text-[13.5px] font-semibold"
        style={{ background: PRIMARY, opacity: !description.trim() || submitting ? 0.5 : 1 }}
      >
        {submitting ? "Submitting..." : "Submit and chat with AI"}
      </button>
    </div>
  );
}
