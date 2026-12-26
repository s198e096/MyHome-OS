import { useState } from "react";
import { TriangleAlert, Check, Loader2 } from "lucide-react";
import { STATUS_COLOR } from "../lib/constants.js";

// Singular / plural name for each kind of document a system can have, in the
// order they're listed.
const DOC_NOUNS = [
  ["Warranty", "warranty", "warranties"],
  ["Receipt", "receipt", "receipts"],
  ["Manual", "manual", "manuals"],
  ["Invoice", "invoice", "invoices"],
  ["Maintenance Invoice", "maintenance invoice", "maintenance invoices"],
  ["Label", "label photo", "label photos"],
];

// "1 warranty, 2 receipts and 1 manual" - what's about to be affected, spelled
// out so the user can see exactly which documents the choice is about.
export function summarizeDocuments(documents) {
  const known = DOC_NOUNS.map(([type, one, many]) => {
    const n = documents.filter((d) => d.type === type).length;
    return n > 0 ? `${n} ${n === 1 ? one : many}` : null;
  }).filter(Boolean);
  const otherCount = documents.filter((d) => !DOC_NOUNS.some(([type]) => type === d.type)).length;
  if (otherCount > 0) known.push(`${otherCount} other ${otherCount === 1 ? "document" : "documents"}`);
  if (known.length <= 1) return known[0] || "";
  return `${known.slice(0, -1).join(", ")} and ${known[known.length - 1]}`;
}

// "Delete system", plus whichever of its tasks and documents are going too.
export function deleteButtonLabel({ deleteTasks, deleteDocuments }) {
  if (deleteTasks && deleteDocuments) return "Delete system, its tasks and documents";
  if (deleteTasks) return "Delete system and its tasks";
  if (deleteDocuments) return "Delete system and its documents";
  return "Delete system";
}

function CheckRow({ checked, onClick, disabled, title, detail }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="w-full flex items-start gap-3 rounded-lg px-3 py-2.5 mb-2 text-left"
      style={{
        border: `1px solid ${checked ? "#F0C9C9" : "#E0E8D3"}`,
        background: checked ? "#FDF4F4" : "white",
        opacity: disabled ? 0.5 : 1,
      }}
    >
      <span
        className="flex items-center justify-center rounded flex-shrink-0"
        style={{
          width: 20,
          height: 20,
          marginTop: 1,
          border: `1.5px solid ${checked ? STATUS_COLOR.red : "#B8B4A8"}`,
          background: checked ? STATUS_COLOR.red : "white",
        }}
      >
        {checked && <Check size={13} color="white" strokeWidth={3} />}
      </span>
      <span className="flex-1 min-w-0">
        <div className="text-[15.5px] font-semibold text-stone-800">{title}</div>
        <div className="text-[13px] text-stone-500 mt-0.5">{detail}</div>
      </span>
    </button>
  );
}

// Shown when a system that still has documents or open tasks is deleted.
// Deleting a system never silently decides what happens to its manuals,
// receipts and warranty papers, or to the tasks scheduled for it: the user
// picks whether each goes with it or stays behind (documents in Docs, tasks in
// Tasks, both under General). Open tasks start ticked - a task for a system
// that no longer exists is rarely wanted - and documents start unticked, since
// receipts and warranty papers can still matter without the system.
// `onChoose({ deleteDocuments, deleteTasks })` does the delete; if it throws,
// nothing was removed and the dialog says so and stays open.
export default function DeleteSystemModal({ visible, name, documents, tasks = [], onChoose, onClose }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [deleteTasks, setDeleteTasks] = useState(true);
  const [deleteDocuments, setDeleteDocuments] = useState(false);

  if (!visible) return null;

  const docCount = documents.length;
  const taskCount = tasks.length;
  const hasDocs = docCount > 0;
  const hasTasks = taskCount > 0;
  const has = [
    hasDocs && `${docCount} ${docCount === 1 ? "document" : "documents"} (${summarizeDocuments(documents)})`,
    hasTasks && `${taskCount} open ${taskCount === 1 ? "task" : "tasks"}`,
  ].filter(Boolean);

  async function choose() {
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await onChoose({ deleteDocuments: hasDocs && deleteDocuments, deleteTasks: hasTasks && deleteTasks });
    } catch {
      setError("Couldn't delete. Nothing was removed - try again.");
      setBusy(false);
    }
  }

  function close() {
    if (busy) return;
    setError("");
    onClose();
  }

  return (
    <div
      className="fixed inset-0 flex items-center justify-center px-6"
      style={{ background: "rgba(22,36,15,0.35)", zIndex: 50 }}
      onClick={close}
    >
      <div className="w-full rounded-2xl bg-white p-4" style={{ border: "1px solid #E0E8D3", maxWidth: 380 }} onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2 mb-1.5">
          <TriangleAlert size={18} color={STATUS_COLOR.red} />
          <div className="text-[17px] font-semibold text-stone-900 flex-1">Delete {name}?</div>
        </div>
        <div className="text-[15px] text-stone-700 mb-3" style={{ lineHeight: "18px" }}>
          This system has {has.join(" and ")}. Tick anything that should be deleted along with it:
        </div>

        {hasTasks && (
          <CheckRow
            checked={deleteTasks}
            onClick={() => setDeleteTasks((v) => !v)}
            disabled={busy}
            title={`Also delete its ${taskCount === 1 ? "open task" : `${taskCount} open tasks`}`}
            detail={deleteTasks ? "Removed for good, from Tasks and the calendar." : "Stays in Tasks and the calendar, under General."}
          />
        )}
        {hasDocs && (
          <CheckRow
            checked={deleteDocuments}
            onClick={() => setDeleteDocuments((v) => !v)}
            disabled={busy}
            title={`Also delete its ${docCount === 1 ? "document" : `${docCount} documents`}`}
            detail={deleteDocuments ? "Deleted for good, including the uploaded files." : "Stays in Documents, under General."}
          />
        )}

        <div className="text-[13.5px] text-stone-500 mt-1 mb-3.5" style={{ lineHeight: "17px" }}>
          Its warranty dates are removed with it either way. Completed tasks and expenses stay, but are no longer tied to a system.
        </div>

        <button
          onClick={choose}
          disabled={busy}
          className="w-full rounded-lg px-3 py-2.5 mb-1 text-[15.5px] font-semibold text-white text-center"
          style={{ background: STATUS_COLOR.red, opacity: busy ? 0.5 : 1 }}
        >
          {deleteButtonLabel({ deleteTasks: hasTasks && deleteTasks, deleteDocuments: hasDocs && deleteDocuments })}
        </button>

        {!!error && <div className="text-[13.5px] mt-1 mb-1 text-center" style={{ color: STATUS_COLOR.red }}>{error}</div>}

        <button onClick={close} disabled={busy} className="w-full py-2 flex items-center justify-center gap-2 mt-1 text-[15px] text-stone-500">
          {busy && <Loader2 size={14} className="animate-spin" />}
          {busy ? "Deleting..." : "Cancel"}
        </button>
      </div>
    </div>
  );
}
