import { Check } from "lucide-react";
import { PRIMARY } from "../lib/constants.js";

// A centered plain-option picker: a title, then a list of rows; the selected
// one (if any) is highlighted with a check. Used for Home's tap-a-task
// "Complete task / Edit task" menu.
export default function SelectModal({ visible, title, options, selectedValue, onSelect, onClose }) {
  if (!visible) return null;
  return (
    <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(22,36,15,0.35)", zIndex: 50 }} onClick={onClose}>
      <div className="w-full rounded-2xl bg-white p-4" style={{ maxWidth: 340 }} onClick={(e) => e.stopPropagation()}>
        <div className="text-[15px] font-semibold text-stone-900 mb-3">{title}</div>
        <div className="flex flex-col gap-1 overflow-y-auto" style={{ maxHeight: 340 }}>
          {options.map((o) => {
            const selected = o.value === selectedValue;
            return (
              <button
                key={o.value}
                onClick={() => onSelect(o.value)}
                className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left"
                style={{ background: selected ? "#F0F5E8" : "transparent" }}
              >
                <span className="text-[13.5px]" style={{ color: selected ? PRIMARY : "#292524", fontWeight: selected ? 600 : 400 }}>{o.label}</span>
                {selected && <Check size={15} color={PRIMARY} />}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
