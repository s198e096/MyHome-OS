import { useState } from "react";
import { ChevronLeft } from "lucide-react";
import { PRIMARY, STATUS_COLOR } from "../lib/constants.js";
import { formSnapshot, formChanged } from "../lib/form-changes.js";
import { useLeaveGuard } from "../lib/use-leave-guard.jsx";
import MultiPhotoPicker from "../components/MultiPhotoPicker.jsx";

const fieldStyle = { border: "1px solid #E0E8D3" };

const COPY = {
  bug: {
    title: "Report a bug/File a complaint",
    prompt: "Describe what happened, and what you expected instead.",
    placeholder: "e.g. The app crashed when I tried to add a system...",
    sent: "Thanks — your bug report has been sent.",
  },
  feedback: {
    title: "Feedback & suggestions",
    prompt: "Tell us what you think, or what you'd like to see.",
    placeholder: "e.g. It'd be great if...",
    sent: "Thanks — your feedback has been sent.",
  },
};

// `value` is sent to the submit-support-message edge function, which uses it
// as the GitHub issue title prefix.
const CATEGORIES = {
  bug: [
    { value: "bug", label: "Bug" },
    { value: "complaint", label: "Complaint" },
  ],
  feedback: [
    { value: "feedback", label: "Feedback" },
    { value: "suggestion", label: "Suggestion" },
  ],
};

// Shared by Report a bug and Feedback & suggestions - same form, just
// different wording and where it's filed (see SupportScreen).
export default function SupportMessageScreen({ type, onBack, onSubmit }) {
  const { title, prompt, placeholder, sent } = COPY[type];
  const options = CATEGORIES[type];
  const [category, setCategory] = useState(options[0].value);
  const [message, setMessage] = useState("");
  const [photoUrls, setPhotoUrls] = useState([]);
  const [error, setError] = useState("");
  const [sending, setSending] = useState(false);
  const [sentMessage, setSentMessage] = useState(false);
  // Once sent, there's nothing left to lose - the dialog shouldn't fire just
  // because the typed text is still sitting in the field.
  const currentSnapshot = formSnapshot({ message, category, photoUrls });
  const [openedSnapshot] = useState(currentSnapshot);
  const { guard, dialog } = useLeaveGuard(!sentMessage && formChanged(openedSnapshot, currentSnapshot));

  async function handleSubmit() {
    if (!message.trim()) return setError("Enter a description before sending.");
    setError("");
    setSending(true);
    try {
      await onSubmit(message.trim(), category, photoUrls);
      setSentMessage(true);
    } catch {
      setError("Couldn't send. Try again.");
    } finally {
      setSending(false);
    }
  }

  return (
    <div>
      <button onClick={guard(onBack)} disabled={sending} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Support
      </button>

      <div className="text-[19px] font-semibold text-stone-900 mb-1">{title}</div>

      {sentMessage ? (
        <>
          <div className="text-[15px] text-stone-500 mt-2 mb-4" style={{ lineHeight: "19px" }}>{sent}</div>
          <button onClick={onBack} className="w-full py-3 rounded-lg text-center text-white text-[15.5px] font-semibold" style={{ background: PRIMARY }}>
            Done
          </button>
        </>
      ) : (
        <>
          <div className="text-[14.5px] text-stone-500 mb-3">{prompt}</div>
          <div className="text-[13.5px] text-stone-500 mb-1">Type</div>
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            className="w-full mb-2 px-3 py-2.5 rounded-lg text-[15.5px] bg-white"
            style={fieldStyle}
          >
            {options.map((o) => (
              <option key={o.value} value={o.value}>{o.label}</option>
            ))}
          </select>

          <textarea
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            placeholder={placeholder}
            rows={6}
            className="w-full mb-3 px-3 py-2.5 rounded-lg text-[15.5px]"
            style={{ ...fieldStyle, minHeight: 140, resize: "vertical" }}
          />

          <MultiPhotoPicker label="Screenshots or photos (optional)" photoUrls={photoUrls} onChange={setPhotoUrls} max={5} />

          {error && <div className="text-[13.5px] mb-2" style={{ color: STATUS_COLOR.red }}>{error}</div>}

          <button
            onClick={handleSubmit}
            disabled={sending}
            className="w-full py-2.5 rounded-lg text-center text-white text-[15.5px] font-semibold"
            style={{ background: PRIMARY, opacity: sending ? 0.6 : 1 }}
          >
            {sending ? "Sending..." : "Send"}
          </button>
        </>
      )}

      {dialog}
    </div>
  );
}
