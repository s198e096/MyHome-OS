import { Plus, ChevronRight, FileText } from "lucide-react";
import { systemShortName, systemIcon } from "../lib/constants.js";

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
    <div className="binder-page">
      <div className="binder-page-head">
        <div className="binder-page-title">Documents</div>
        <button onClick={onAdd} className="binder-page-action">
          <Plus size={15} />
          Add document
        </button>
      </div>

      <div className="binder-section">
        <span className="binder-tab binder-tab-docs">Docs</span>
        {isEmpty ? (
          <div className="binder-section-empty">No documents yet.</div>
        ) : (
          <div className="binder-list">
            {groups.map(({ sys, count }) => {
              const Icon = systemIcon(sys);
              return (
                <button key={sys.id} onClick={() => onSelectSystem(sys)} className="binder-row binder-row-button">
                  <span className="binder-row-icon">
                    <Icon size={17} color="#5F5B50" />
                  </span>
                  <div className="binder-row-body">
                    <div className="binder-row-title">{systemShortName(sys)}</div>
                  </div>
                  <span className="binder-row-meta">
                    {count}
                    <ChevronRight size={15} color="#B8B4A8" />
                  </span>
                </button>
              );
            })}
            {generalCount > 0 && (
              <button onClick={onSelectGeneral} className="binder-row binder-row-button">
                <span className="binder-row-icon">
                  <FileText size={17} color="#5F5B50" />
                </span>
                <div className="binder-row-body">
                  <div className="binder-row-title">General</div>
                </div>
                <span className="binder-row-meta">
                  {generalCount}
                  <ChevronRight size={15} color="#B8B4A8" />
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
