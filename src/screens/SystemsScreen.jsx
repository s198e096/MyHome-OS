import { Plus, ChevronRight } from "lucide-react";
import { CATEGORY_META, UNKNOWN_CATEGORY_META, FREE_SYSTEM_LIMIT, STATUS_BG, systemShortName, systemIcon } from "../lib/constants.js";
import { systemStatus } from "../lib/forecast.js";
import StatusDot from "../components/StatusDot.jsx";

export default function SystemsScreen({ systems, tasks, onSelect, onAdd, atLimit }) {
  return (
    <div className="binder-page">
      <div className="binder-page-head">
        <div className="binder-page-title">Systems</div>
        <button onClick={onAdd} className="binder-page-action">
          <Plus size={15} />
          Add system
        </button>
      </div>

      {atLimit && (
        <div className="rounded-xl px-4 py-3 text-[15px]" style={{ background: STATUS_BG.yellow, color: "#92400E" }}>
          Free plan limit reached ({FREE_SYSTEM_LIMIT} systems). Click "Add system" to upgrade for unlimited systems.
        </div>
      )}

      <div className="binder-section">
        <span className="binder-tab binder-tab-systems">Systems</span>
        {systems.length === 0 ? (
          <div className="binder-section-empty">No systems tracked yet.</div>
        ) : (
          <div className="binder-list">
            {systems.map((s) => {
              const meta = CATEGORY_META[s.category] || UNKNOWN_CATEGORY_META;
              const Icon = systemIcon(s);
              const status = systemStatus(s, tasks);
              return (
                <button key={s.id} onClick={() => onSelect(s)} className="binder-row binder-row-button">
                  <span className="binder-row-icon">
                    <Icon size={17} color="#5F5B50" />
                  </span>
                  <div className="binder-row-body" style={{ paddingLeft: 0 }}>
                    <div className="binder-row-title">{systemShortName(s)}</div>
                    <div className="binder-row-sub">
                      {[s.category === "appliance" ? meta.label : "", s.location].filter(Boolean).join(" · ")}
                    </div>
                  </div>
                  <span className="binder-row-meta">
                    <StatusDot status={status} />
                    <ChevronRight size={15} color="#B8B4A8" />
                  </span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
