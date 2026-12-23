import { Plus, ChevronRight, FileText } from "lucide-react";
import { PRIMARY, systemShortName, systemIcon } from "../lib/constants.js";

// First page of Documents: a system per row (only systems that actually have
// documents), tap through to see that system's documents — rather than one
// flat list of every document across every system.
export default function DocsScreen({ documents, systems, onSelectSystem, onSelectGeneral, onAdd }) {
  const groups = systems
    .map((sys) => ({ sys, count: documents.filter((d) => d.systemId === sys.id).length }))
    .filter((g) => g.count > 0);
  const generalCount = documents.filter((d) => !d.systemId).length;
  const isEmpty = groups.length === 0 && generalCount === 0;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <div className="text-[17px] font-semibold text-stone-900">Documents</div>
        <button onClick={onAdd} className="rounded-full p-1.5" style={{ background: PRIMARY }}>
          <Plus size={16} color="white" />
        </button>
      </div>

      <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
        {groups.map(({ sys, count }, i) => {
          const Icon = systemIcon(sys);
          return (
            <button
              key={sys.id}
              onClick={() => onSelectSystem(sys)}
              className="w-full flex items-center justify-between py-2.5 text-left"
              style={{ borderBottom: i < groups.length - 1 || generalCount > 0 ? "1px solid #E7EEDB" : "none" }}
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="rounded-lg p-2 flex-shrink-0" style={{ background: "#F5F8F0" }}>
                  <Icon size={17} color="#5F5B50" />
                </div>
                <div className="text-[13.5px] text-stone-800 truncate">{systemShortName(sys)}</div>
              </div>
              <div className="flex items-center gap-2 pl-2 flex-shrink-0">
                <div className="text-[12px] text-stone-400">{count}</div>
                <ChevronRight size={15} color="#B8B4A8" />
              </div>
            </button>
          );
        })}
        {generalCount > 0 && (
          <button onClick={onSelectGeneral} className="w-full flex items-center justify-between py-2.5 text-left">
            <div className="flex items-center gap-3 min-w-0">
              <div className="rounded-lg p-2 flex-shrink-0" style={{ background: "#F5F8F0" }}>
                <FileText size={17} color="#5F5B50" />
              </div>
              <div className="text-[13.5px] text-stone-800">General</div>
            </div>
            <div className="flex items-center gap-2 pl-2 flex-shrink-0">
              <div className="text-[12px] text-stone-400">{generalCount}</div>
              <ChevronRight size={15} color="#B8B4A8" />
            </div>
          </button>
        )}
        {isEmpty && <div className="py-3 text-[13px] text-stone-400">No documents yet.</div>}
      </div>
    </div>
  );
}
