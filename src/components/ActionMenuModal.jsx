import { X, ChevronRight } from "lucide-react";
import { PRIMARY } from "../lib/constants.js";

// A centered action-sheet: a title, then one full-width row per action
// (icon, label, optional description, trailing chevron). Used for Home's
// "What would you like to do?" button.
export default function ActionMenuModal({ visible, title, actions, onSelect, onClose }) {
  if (!visible) return null;
  return (
    <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(22,36,15,0.35)", zIndex: 50 }} onClick={onClose}>
      <div
        className="w-full rounded-3xl bg-white p-4"
        style={{ maxWidth: 360, maxHeight: "80vh", display: "flex", flexDirection: "column" }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between mb-3">
          <div className="text-[15px] font-semibold" style={{ color: PRIMARY }}>{title}</div>
          <button onClick={onClose} aria-label="Close">
            <X size={18} color="#78716c" />
          </button>
        </div>
        <div className="overflow-y-auto flex flex-col gap-2" style={{ maxHeight: 460 }}>
          {actions.map((a) => {
            const Icon = a.icon;
            return (
              <button
                key={a.value}
                onClick={() => onSelect(a.value)}
                disabled={a.disabled}
                className="w-full flex items-center gap-3 rounded-2xl p-3 text-left"
                style={{ background: "#F5F8F0", border: "1px solid #E0E8D3", opacity: a.disabled ? 0.6 : 1 }}
              >
                {Icon && (
                  <span className="rounded-xl bg-white flex items-center justify-center flex-shrink-0" style={{ width: 38, height: 38 }}>
                    <Icon size={18} color={PRIMARY} />
                  </span>
                )}
                <span className="flex-1 min-w-0">
                  <div className="text-[13.5px] font-semibold text-stone-900">{a.label}</div>
                  {a.description && <div className="text-[11.5px] text-stone-500">{a.description}</div>}
                </span>
                <ChevronRight size={16} color="#B8B4A8" className="flex-shrink-0" />
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
