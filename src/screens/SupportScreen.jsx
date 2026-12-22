import { ChevronLeft, ChevronRight } from "lucide-react";

const CONTACT_EMAIL = "support@myhouseos.com";

const ROWS = [
  { key: "contact", label: "Contact us", sub: CONTACT_EMAIL },
  { key: "bug", label: "Report a bug/File a complaint", sub: "Tell us what went wrong" },
  { key: "feedback", label: "Feedback & suggestions", sub: "Tell us what you'd like to see" },
];

export default function SupportScreen({ onBack, onContact, onReportBug, onFeedback }) {
  const handlers = { contact: onContact, bug: onReportBug, feedback: onFeedback };

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1 mb-3 text-[13px] text-stone-500">
        <ChevronLeft size={16} /> Account
      </button>

      <div className="text-[17px] font-semibold text-stone-900 mb-4">Support</div>

      <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
        {ROWS.map(({ key, label, sub }, i) => (
          <button
            key={key}
            onClick={handlers[key]}
            className="w-full flex items-center justify-between py-3 text-left"
            style={{ borderBottom: i < ROWS.length - 1 ? "1px solid #E7EEDB" : "none" }}
          >
            <div className="flex-1 min-w-0 pr-2">
              <div className="text-[13.5px] text-stone-800">{label}</div>
              <div className="text-[11.5px] text-stone-400">{sub}</div>
            </div>
            <ChevronRight size={15} color="#B8B4A8" />
          </button>
        ))}
      </div>
    </div>
  );
}
