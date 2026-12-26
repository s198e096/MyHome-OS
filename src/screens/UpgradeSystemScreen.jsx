import { useState } from "react";
import { ChevronLeft, ChevronRight } from "lucide-react";
import { CATEGORY_META, UNKNOWN_CATEGORY_META, systemShortName, systemIcon } from "../lib/constants.js";

// Reached from Home's "Upgrade a system" action. First asks whether this
// upgrade replaces a system already tracked here - if so, which one, so it
// can be archived once the new one is saved - or is a system that was never
// tracked before, which is just a regular add with nothing to retire.
export default function UpgradeSystemScreen({ systems, onBack, onPickNew, onPickReplacement }) {
  const [choosingReplacement, setChoosingReplacement] = useState(false);
  const activeSystems = systems.filter((s) => !s.archived);

  if (choosingReplacement) {
    return (
      <div>
        <button onClick={() => setChoosingReplacement(false)} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
          <ChevronLeft size={16} /> Back
        </button>
        <div className="text-[19px] font-semibold text-stone-900 mb-1">Which system is this replacing?</div>
        <div className="text-[14.5px] text-stone-500 mb-4">It&apos;ll be archived once you save the new one.</div>
        <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
          {activeSystems.length === 0 && <div className="py-3 text-[15px] text-stone-400">No systems to replace yet.</div>}
          {activeSystems.map((s) => {
            const meta = CATEGORY_META[s.category] || UNKNOWN_CATEGORY_META;
            const Icon = systemIcon(s) || meta.icon;
            return (
              <button
                key={s.id}
                onClick={() => onPickReplacement(s)}
                className="w-full flex items-center justify-between py-2.5"
                style={{ borderBottom: "1px solid #E7EEDB" }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="rounded-lg p-2" style={{ background: "#F5F8F0" }}>
                    <Icon size={17} color="#5F5B50" />
                  </div>
                  <div className="min-w-0 text-left">
                    <div className="text-[15.5px] text-stone-800 truncate">{systemShortName(s)}</div>
                    <div className="text-[13px] text-stone-400 truncate">
                      {meta.label}{s.location ? ` · ${s.location}` : ""}
                    </div>
                  </div>
                </div>
                <ChevronRight size={15} color="#B8B4A8" />
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Home
      </button>
      <div className="text-[19px] font-semibold text-stone-900 mb-1">Upgrade a system</div>
      <div className="text-[14.5px] text-stone-500 mb-4">Is this replacing a system you already track here?</div>

      <button
        onClick={() => setChoosingReplacement(true)}
        className="w-full text-left rounded-xl bg-white p-4 mb-3"
        style={{ border: "1px solid #E0E8D3" }}
      >
        <div className="text-[16px] font-semibold text-stone-900 mb-1">Yes, replacing one I track</div>
        <div className="text-[13.5px] text-stone-500">Pick which one — it&apos;ll be archived once the new one is saved.</div>
      </button>

      <button onClick={onPickNew} className="w-full text-left rounded-xl bg-white p-4 mb-3" style={{ border: "1px solid #E0E8D3" }}>
        <div className="text-[16px] font-semibold text-stone-900 mb-1">No, it&apos;s a new system</div>
        <div className="text-[13.5px] text-stone-500">Nothing to retire — adds it like any other system.</div>
      </button>
    </div>
  );
}
