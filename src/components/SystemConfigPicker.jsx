import { useState } from "react";
import { Check, HelpCircle } from "lucide-react";
import { PRIMARY, ACCENT_YELLOW } from "../lib/constants.js";
import { systemTypeSet } from "../lib/system-types.js";

// A compact "which kind is it?" picker for the Add/Edit system form, for
// systems that have configurations to choose from (HVAC, water heater,
// generator, solar, EV charger). Picking a type sets it as its own value,
// kept separate from the Brand field (which stays for the actual
// manufacturer). "Not sure?" opens a short yes/no guide that ends by
// highlighting a suggested type — the same questions onboarding asks, inline.
export default function SystemConfigPicker({ category, type, onPick, title, subtitle }) {
  const set = systemTypeSet(category);
  const [guiding, setGuiding] = useState(false);
  const [node, setNode] = useState("start");
  const [history, setHistory] = useState([]);
  const [suggested, setSuggested] = useState(null);
  if (!set) return null;

  const current = set.tree[node];

  function reset() {
    setNode("start");
    setHistory([]);
    setSuggested(null);
  }

  function answer(yes) {
    const next = current[yes ? "yes" : "no"];
    if (set.tree[next]) {
      setHistory((h) => [...h, node]);
      setNode(next);
    } else {
      setSuggested(next);
      setGuiding(false);
    }
  }

  function back() {
    if (history.length === 0) {
      setGuiding(false);
      return;
    }
    setNode(history[history.length - 1]);
    setHistory((h) => h.slice(0, -1));
  }

  return (
    <div className="rounded-xl bg-white p-3 mb-2" style={{ border: "1px solid #E0E8D3" }}>
      <div className="text-[15px] font-semibold text-stone-800 mb-0.5">{title || `Type of ${set.noun}`}</div>
      <div className="text-[13px] text-stone-500 mb-2">
        {subtitle || (suggested ? "Based on your answers, this looks like yours - tap to use it." : "Optional. Helps identify which kind this is.")}
      </div>

      {guiding ? (
        <div className="rounded-lg p-3 mb-1" style={{ background: "#EAF1F8" }}>
          <div className="text-[14.5px] mb-3" style={{ color: "#3B5169" }}>{current.text}</div>
          <div className="flex gap-2">
            <button type="button" onClick={() => answer(true)} className="flex-1 py-2 rounded-lg text-center text-[15px] font-semibold text-white" style={{ background: PRIMARY }}>
              Yes
            </button>
            <button type="button" onClick={() => answer(false)} className="flex-1 py-2 rounded-lg text-center bg-white text-[15px] font-semibold text-stone-700" style={{ border: "1px solid #E0E8D3" }}>
              No
            </button>
          </div>
          <button type="button" onClick={back} className="mt-2 text-[13.5px] text-stone-500">
            {history.length === 0 ? "Cancel" : "Back"}
          </button>
        </div>
      ) : (
        <>
          {set.options.map((o) => {
            const selected = type === o.key;
            const isSuggested = suggested === o.key;
            return (
              <button
                key={o.key}
                type="button"
                onClick={() => onPick(o.key)}
                className="w-full flex items-center justify-between py-2 px-2.5 mb-1 rounded-lg text-left"
                style={{
                  background: isSuggested && !selected ? ACCENT_YELLOW : selected ? "#F5F8F0" : "white",
                  border: selected || isSuggested ? `1.5px solid ${PRIMARY}` : "1px solid #E0E8D3",
                }}
              >
                <span className="flex-1 min-w-0">
                  <div className="text-[15px] text-stone-800" style={{ fontWeight: selected ? 600 : 400 }}>{o.label}</div>
                  {!!o.hint && <div className="text-[12.5px] text-stone-400">{o.hint}</div>}
                </span>
                {selected && <Check size={15} color={PRIMARY} />}
              </button>
            );
          })}
          <button
            type="button"
            onClick={() => {
              reset();
              setGuiding(true);
            }}
            className="flex items-center gap-1.5 mt-1 py-1"
          >
            <HelpCircle size={14} color={PRIMARY} />
            <span className="text-[14.5px] font-semibold" style={{ color: PRIMARY }}>Not sure? Help me choose</span>
          </button>
        </>
      )}
    </div>
  );
}
