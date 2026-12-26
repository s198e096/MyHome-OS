import { useState } from "react";
import { ChevronLeft, ChevronRight, FileText, Receipt, Shield, BookOpen, Wrench, Tag, Pencil, ExternalLink, Trash2, X } from "lucide-react";
import { STATUS_COLOR } from "../lib/constants.js";
import { isManualsLibUrl, opensInBrowser, MANUALSLIB_NAME } from "../lib/manual-links.js";

const CATEGORY_ICON = { Warranty: Shield, Receipt: Receipt, Manual: BookOpen, Invoice: FileText, "Maintenance Invoice": Wrench, Label: Tag };
const CATEGORY_LABEL = { Receipt: "Receipts", Manual: "Manuals", Invoice: "Invoices", "Maintenance Invoice": "Maintenance Invoices", Label: "Label photos" };
const CATEGORY_ORDER = ["Warranty", "Receipt", "Manual", "Invoice", "Maintenance Invoice", "Label"];

const categoryOf = (d) => (CATEGORY_ORDER.includes(d.type) ? d.type : "Other");

// Second page of Documents, reached by tapping a system (or "General") on the
// first page. Shows that bucket's document categories first rather than one
// flat list — picking a category lists just its documents, and clicking one
// opens a viewer that can page left/right between every other previewable
// document in that same category. Manuals open straight in a new tab (so
// never reach the viewer), which means they carry their own trash button on
// the list, with an inline "Delete this manual?" confirm.
export default function SystemDocsScreen({ title, documents, onBack, onEdit, onDelete }) {
  const [category, setCategory] = useState(null);
  const [viewerDocs, setViewerDocs] = useState([]);
  const [viewerIndex, setViewerIndex] = useState(0);
  const [viewerOpen, setViewerOpen] = useState(false);
  const [confirmingId, setConfirmingId] = useState(null);
  const [deleting, setDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState("");

  const known = CATEGORY_ORDER.map((type) => ({ type, docs: documents.filter((d) => d.type === type) })).filter((g) => g.docs.length > 0);
  const other = documents.filter((d) => !CATEGORY_ORDER.includes(d.type));
  const groups = other.length ? [...known, { type: "Other", docs: other }] : known;

  function askDelete(id) {
    setDeleteError("");
    setConfirmingId(id);
  }

  async function confirmDelete(d) {
    setDeleting(true);
    setDeleteError("");
    try {
      await onDelete(d.id);
      setConfirmingId(null);
      const stillInCategory = documents.some((x) => x.id !== d.id && categoryOf(x) === category);
      if (!stillInCategory) setCategory(null);
    } catch {
      setDeleteError("Couldn't delete. Try again.");
    } finally {
      setDeleting(false);
    }
  }

  if (!category) {
    return (
      <div>
        <button onClick={onBack} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
          <ChevronLeft size={16} /> Documents
        </button>
        <div className="text-[19px] font-semibold text-stone-900 mb-3">{title}</div>
        <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
          {groups.map(({ type, docs }, i) => {
            const Icon = CATEGORY_ICON[type] || FileText;
            return (
              <button
                key={type}
                onClick={() => setCategory(type)}
                className="w-full flex items-center justify-between py-2.5 text-left"
                style={{ borderBottom: i < groups.length - 1 ? "1px solid #E7EEDB" : "none" }}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div className="rounded-lg p-2 flex-shrink-0" style={{ background: "#F5F8F0" }}>
                    <Icon size={17} color="#5F5B50" />
                  </div>
                  <div className="text-[15.5px] text-stone-800 truncate">{CATEGORY_LABEL[type] || type}</div>
                </div>
                <div className="flex items-center gap-2 pl-2 flex-shrink-0">
                  <div className="text-[13.5px] text-stone-400">{docs.length}</div>
                  <ChevronRight size={15} color="#B8B4A8" />
                </div>
              </button>
            );
          })}
          {groups.length === 0 && <div className="py-3 text-[15px] text-stone-400">No documents here yet.</div>}
        </div>
      </div>
    );
  }

  const categoryDocs = groups.find((g) => g.type === category)?.docs || [];
  const viewableDocs = categoryDocs.filter((d) => d.photoUrl && !opensInBrowser(d.photoUrl));

  function handleClick(d) {
    if (opensInBrowser(d.photoUrl)) {
      window.open(d.photoUrl, "_blank", "noopener,noreferrer");
    } else if (d.photoUrl) {
      const idx = viewableDocs.findIndex((x) => x.id === d.id);
      setViewerDocs(viewableDocs);
      setViewerIndex(idx === -1 ? 0 : idx);
      setViewerOpen(true);
    } else {
      onEdit(d);
    }
  }

  const current = viewerDocs[viewerIndex];

  return (
    <div>
      <button onClick={() => setCategory(null)} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> {title}
      </button>
      <div className="text-[19px] font-semibold text-stone-900 mb-3">{CATEGORY_LABEL[category] || category}</div>
      <div className="rounded-xl bg-white px-3" style={{ border: "1px solid #E0E8D3" }}>
        {categoryDocs.map((d, i) => {
          const linksOut = opensInBrowser(d.photoUrl);
          const canDelete = !!onDelete && (d.type === "Manual" || linksOut);
          const confirming = confirmingId === d.id;
          return (
            <div key={d.id} style={{ borderBottom: i < categoryDocs.length - 1 ? "1px solid #E7EEDB" : "none" }}>
              <div className="flex items-center">
                <button onClick={() => handleClick(d)} className="flex items-center justify-between gap-3 py-2.5 flex-1 min-w-0 text-left">
                  <div className="flex items-center gap-3 min-w-0">
                    {d.photoUrl && !linksOut ? (
                      <img
                        src={d.photoUrl}
                        alt=""
                        className="rounded-lg object-cover flex-shrink-0"
                        style={{ width: 34, height: 34, border: "1px solid #E0E8D3" }}
                      />
                    ) : (
                      <FileText size={17} color="#5F5B50" />
                    )}
                    <div className="text-[15.5px] text-stone-800 truncate">{d.label}</div>
                  </div>
                  {linksOut && <ExternalLink size={14} color="#B8B4A8" className="flex-shrink-0" />}
                </button>
                {canDelete && !confirming && (
                  <button onClick={() => askDelete(d.id)} aria-label={`Delete ${d.label}`} className="pl-3 py-2.5 flex-shrink-0">
                    <Trash2 size={16} color="#9C978C" />
                  </button>
                )}
              </div>

              {confirming && (
                <div className="pb-2.5">
                  <div className="flex items-center gap-2">
                    <div className="flex-1 text-[14.5px] text-stone-600">
                      {isManualsLibUrl(d.photoUrl) ? "Remove this manual link?" : "Delete this manual?"}
                    </div>
                    <button
                      onClick={() => setConfirmingId(null)}
                      disabled={deleting}
                      className="rounded-full px-3 py-1.5"
                      style={{ border: "1px solid #D8D5CB", opacity: deleting ? 0.5 : undefined }}
                    >
                      <span className="text-[13.5px] font-semibold text-stone-700">Cancel</span>
                    </button>
                    <button
                      onClick={() => confirmDelete(d)}
                      disabled={deleting}
                      className="rounded-full px-3 py-1.5"
                      style={{ background: STATUS_COLOR.red, opacity: deleting ? 0.6 : undefined }}
                    >
                      <span className="text-[13.5px] font-semibold text-white">{deleting ? "Deleting..." : "Delete"}</span>
                    </button>
                  </div>
                  {!!deleteError && <div className="text-[13.5px] mt-1.5" style={{ color: STATUS_COLOR.red }}>{deleteError}</div>}
                </div>
              )}
            </div>
          );
        })}
        {categoryDocs.length === 0 && <div className="py-3 text-[15px] text-stone-400">No documents here yet.</div>}
      </div>

      {viewerOpen && current && (
        <div
          className="fixed inset-0 flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.92)", zIndex: 60 }}
          onClick={() => setViewerOpen(false)}
        >
          <button onClick={() => setViewerOpen(false)} aria-label="Close" style={{ position: "absolute", top: 20, right: 20 }}>
            <X size={24} color="white" />
          </button>
          <button
            onClick={(e) => {
              e.stopPropagation();
              setViewerOpen(false);
              onEdit(current);
            }}
            className="flex items-center gap-1"
            style={{ position: "absolute", top: 20, left: 20 }}
          >
            <Pencil size={16} color="white" />
            <span className="text-[15px] font-semibold text-white">Edit</span>
          </button>

          {viewerIndex > 0 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setViewerIndex((i) => i - 1);
              }}
              style={{ position: "absolute", left: 12, top: "50%", transform: "translateY(-50%)" }}
            >
              <ChevronLeft size={28} color="white" />
            </button>
          )}
          {viewerIndex < viewerDocs.length - 1 && (
            <button
              onClick={(e) => {
                e.stopPropagation();
                setViewerIndex((i) => i + 1);
              }}
              style={{ position: "absolute", right: 12, top: "50%", transform: "translateY(-50%)" }}
            >
              <ChevronRight size={28} color="white" />
            </button>
          )}

          <img
            src={current.photoUrl}
            alt=""
            style={{ maxWidth: "92%", maxHeight: "70%", objectFit: "contain" }}
            onClick={(e) => e.stopPropagation()}
          />

          <div style={{ position: "absolute", bottom: 24, left: 20, right: 20, textAlign: "center" }}>
            <div className="text-[14.5px] font-semibold" style={{ color: "white" }}>
              {current.label}
              {isManualsLibUrl(current.photoUrl) ? ` · opens on ${MANUALSLIB_NAME}` : ""}
            </div>
            {viewerDocs.length > 1 && (
              <div className="text-[12.5px] mt-1" style={{ color: "rgba(255,255,255,0.65)" }}>
                {viewerIndex + 1} of {viewerDocs.length}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
