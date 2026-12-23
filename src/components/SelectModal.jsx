import { useState } from "react";
import { Check, Plus } from "lucide-react";
import { PRIMARY } from "../lib/constants.js";

const fieldStyle = { border: "1px solid #E0E8D3" };

// A centered plain-option picker: a title, then a list of rows; the selected
// one (if any) is highlighted with a check. Pass `allowCustom` to also offer
// a free-text entry for values not in the preset list.
export default function SelectModal({
  visible,
  title,
  options,
  selectedValue,
  onSelect,
  onClose,
  allowCustom,
  customLabel = "Custom...",
  customTitle = "Custom value",
  customPlaceholder = "Type a value",
}) {
  const [customDraft, setCustomDraft] = useState(null);

  if (!visible) return null;

  function handleClose() {
    setCustomDraft(null);
    onClose();
  }

  function handleSelect(value) {
    setCustomDraft(null);
    onSelect(value);
  }

  function confirmCustom() {
    const trimmed = customDraft.trim();
    if (!trimmed) return;
    handleSelect(trimmed);
  }

  // The current value might not be one of the preset options (e.g. a custom
  // one chosen earlier, or something an AI scan filled in) — show it as a
  // selectable row instead of silently dropping it.
  const current = options.some((o) => o.value === selectedValue) ? null : selectedValue;
  const allOptions = current ? [...options, { value: current, label: current }] : options;

  return (
    <div className="fixed inset-0 flex items-center justify-center px-6" style={{ background: "rgba(22,36,15,0.35)", zIndex: 50 }} onClick={handleClose}>
      <div className="w-full rounded-2xl bg-white p-4" style={{ maxWidth: 340 }} onClick={(e) => e.stopPropagation()}>
        <div className="text-[15px] font-semibold text-stone-900 mb-3">{customDraft !== null ? customTitle : title}</div>
        {customDraft !== null ? (
          <div>
            <input
              value={customDraft}
              onChange={(e) => setCustomDraft(e.target.value)}
              placeholder={customPlaceholder}
              autoFocus
              onKeyDown={(e) => e.key === "Enter" && confirmCustom()}
              className="w-full px-3 py-2.5 rounded-lg text-[13.5px] mb-3"
              style={fieldStyle}
            />
            <div className="flex gap-2">
              <button onClick={() => setCustomDraft(null)} className="flex-1 py-2.5 rounded-lg text-center text-[13px] font-semibold text-stone-600" style={fieldStyle}>
                Back
              </button>
              <button
                onClick={confirmCustom}
                disabled={!customDraft.trim()}
                className="flex-1 py-2.5 rounded-lg text-center text-[13px] font-semibold text-white"
                style={{ background: PRIMARY, opacity: customDraft.trim() ? 1 : 0.5 }}
              >
                Use this
              </button>
            </div>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1 overflow-y-auto" style={{ maxHeight: 340 }}>
              {allOptions.map((o) => {
                const selected = o.value === selectedValue;
                return (
                  <button
                    key={o.value}
                    onClick={() => handleSelect(o.value)}
                    className="w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-left"
                    style={{ background: selected ? "#F0F5E8" : "transparent" }}
                  >
                    <span className="text-[13.5px]" style={{ color: selected ? PRIMARY : "#292524", fontWeight: selected ? 600 : 400 }}>{o.label}</span>
                    {selected && <Check size={15} color={PRIMARY} />}
                  </button>
                );
              })}
            </div>
            {allowCustom && (
              <button onClick={() => setCustomDraft("")} className="flex items-center gap-1.5 py-2.5 px-3 mt-1">
                <Plus size={14} color={PRIMARY} />
                <span className="text-[13.5px] font-semibold" style={{ color: PRIMARY }}>{customLabel}</span>
              </button>
            )}
          </>
        )}
      </div>
    </div>
  );
}
