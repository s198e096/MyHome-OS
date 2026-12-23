import { useState } from "react";
import { ChevronLeft, ChevronRight, Pencil, Shield, ShieldCheck, Clock, FileText, Image as ImageIcon, X, AlertTriangle } from "lucide-react";
import { PRIMARY, CATEGORY_META, UNKNOWN_CATEGORY_META, STATUS_COLOR, STATUS_BG, systemName, systemIcon } from "../lib/constants.js";
import { TODAY, money, replacementYear, replacementPlan, formatMonths, systemStatus } from "../lib/forecast.js";
import { warrantyState } from "../lib/warranty-status.js";
import { systemTypeSet } from "../lib/system-types.js";
import { systemFields, conditionLabel } from "../lib/system-fields.js";
import LedgerRow from "../components/LedgerRow.jsx";

// Brighter variants of STATUS_COLOR for use on the dark hero panel, where the
// normal (darker) status colors wouldn't read clearly.
const STATUS_BRIGHT = { green: "#8FD169", yellow: "#F0C14B", red: "#E2726B" };
const STATUS_LABEL = { green: "On track", yellow: "Needs attention", red: "Overdue" };

function SpecTile({ label, value, valueColor, mono }) {
  return (
    <div className="rounded-xl p-3" style={{ flexBasis: "48%", flexGrow: 1, background: "white", border: "1px solid #E0E8D3" }}>
      <div className="text-[10px] font-semibold text-stone-400" style={{ letterSpacing: 0.6 }}>{label.toUpperCase()}</div>
      <div className="text-[14px] font-semibold mt-1 truncate" style={{ color: valueColor || "#1C2B14", fontFamily: mono ? "monospace" : undefined }}>
        {value}
      </div>
    </div>
  );
}

export default function SystemDetail({ sys, tasks, documents, warranties, problems = [], onBack, onEdit, onEditTask, onEditDocument, onOpenProblem }) {
  const meta = CATEGORY_META[sys.category] || UNKNOWN_CATEGORY_META;
  const fields = systemFields(sys.category, sys.systemType);
  const warranty = warrantyState(sys, warranties, TODAY.toISOString().slice(0, 10));
  const Icon = systemIcon(sys);
  const hasEstimate = !!sys.purchaseDate && sys.expectedLifeYears != null && sys.replacementCost != null;
  const plan = replacementPlan(sys);
  const status = systemStatus(sys, tasks);
  const [photoViewerOpen, setPhotoViewerOpen] = useState(false);

  // The life bar only needs the install date and expected life, not a replacement cost.
  const hasLife = !!sys.purchaseDate && sys.expectedLifeYears > 0;
  let lifePct = null;
  let ageYears = null;
  if (hasLife) {
    ageYears = Math.max(0, (TODAY - new Date(sys.purchaseDate)) / (365.25 * 86400000));
    lifePct = Math.max(0, Math.min(100, Math.round((ageYears / sys.expectedLifeYears) * 100)));
  }
  const subtitle = [meta.label, sys.location].filter(Boolean).join(" · ");
  const showPhoto = !!sys.photoUrl && !/\.pdf$/i.test(sys.photoUrl);
  const lifeColor = lifePct == null ? "#D9E8C4" : lifePct >= 90 ? STATUS_BRIGHT.red : lifePct >= 60 ? STATUS_BRIGHT.yellow : STATUS_BRIGHT.green;

  return (
    <div>
      <div className="flex items-center justify-between mb-3">
        <button onClick={onBack} className="flex items-center gap-1 text-[13px] text-stone-500">
          <ChevronLeft size={16} /> Systems
        </button>
        <button onClick={onEdit} className="flex items-center gap-1 text-[13px] font-semibold" style={{ color: PRIMARY }}>
          <Pencil size={14} /> Edit
        </button>
      </div>

      <div className="mb-4" style={{ borderRadius: 18, boxShadow: "0 6px 14px rgba(10,15,7,0.22)" }}>
        <div style={{ borderRadius: 18, overflow: "hidden", border: "1px solid rgba(255,255,255,0.08)", background: "linear-gradient(180deg, #1C2B14 0%, #0A0F07 100%)" }}>
          {showPhoto && (
            <button
              onClick={() => setPhotoViewerOpen(true)}
              className="w-full flex items-center justify-between px-4 py-2.5 text-left"
              style={{ borderBottom: "1px solid rgba(255,255,255,0.08)" }}
            >
              <div className="flex items-center gap-2">
                <ImageIcon size={14} color="#D9E8C4" />
                <span className="text-[12.5px] font-semibold" style={{ color: "#D9E8C4" }}>View photo</span>
              </div>
              <ChevronRight size={14} color="#9FB08A" />
            </button>
          )}

          <div className="p-4">
            <div className="flex items-start justify-between gap-2">
              <div className="flex items-center gap-3 flex-1 min-w-0">
                <div
                  className="rounded-xl flex items-center justify-center flex-shrink-0"
                  style={{ width: 46, height: 46, background: "rgba(255,255,255,0.08)", border: "1px solid rgba(255,255,255,0.16)" }}
                >
                  <Icon size={22} color="#D9E8C4" />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-[17px] font-bold text-white">{systemName(sys)}</div>
                  {!!subtitle && <div className="text-[12px] mt-0.5 truncate" style={{ color: "#9FB08A" }}>{subtitle}</div>}
                  {sys.warrantyRegistered && (
                    <div className="flex items-center gap-1 mt-1.5 rounded-full px-2 py-0.5" style={{ background: "rgba(143,209,105,0.16)", width: "fit-content" }}>
                      <ShieldCheck size={11} color={STATUS_BRIGHT.green} />
                      <span className="text-[10.5px] font-semibold" style={{ color: STATUS_BRIGHT.green }}>Registered with vendor</span>
                    </div>
                  )}
                </div>
              </div>
              <div className="rounded-full px-2.5 py-1 flex items-center gap-1.5 flex-shrink-0" style={{ background: "rgba(255,255,255,0.08)" }}>
                <div style={{ width: 6, height: 6, borderRadius: 3, background: STATUS_BRIGHT[status] }} />
                <span className="text-[11px] font-semibold" style={{ color: "#D9E8C4" }}>{STATUS_LABEL[status]}</span>
              </div>
            </div>

            <div className="mt-4 pt-3.5" style={{ borderTop: "1px solid rgba(255,255,255,0.08)" }}>
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[11px]" style={{ color: "#9FB08A" }}>Expected life used</span>
                <span className="text-[12px] font-bold" style={{ color: "#D9E8C4" }}>{lifePct != null ? `${lifePct}%` : "—"}</span>
              </div>
              <div className="rounded-full overflow-hidden" style={{ height: 6, background: "rgba(255,255,255,0.12)" }}>
                <div className="rounded-full" style={{ width: `${lifePct ?? 0}%`, height: 6, background: lifeColor }} />
              </div>
              <div className="text-[11px] mt-1.5" style={{ color: "#9FB08A" }}>
                {lifePct != null ? `${Number(ageYears.toFixed(1))} of ${sys.expectedLifeYears} years` : "Add the install date and expected life to track this."}
              </div>
            </div>
          </div>
        </div>
      </div>

      <div className="flex flex-wrap gap-2 mb-4">
        {(() => {
          const set = systemTypeSet(sys.category);
          if (!set) return null;
          const opt = set.options.find((o) => o.key === sys.systemType);
          return <SpecTile label="Type" value={opt ? opt.label : sys.systemType || "Not set"} />;
        })()}
        {!!fields.typeField && (
          <SpecTile
            label={fields.typeField.label}
            value={fields.typeField.options.find((o) => o.key === sys.systemType)?.label || "Not set"}
          />
        )}
        {fields.condition && <SpecTile label="Condition" value={conditionLabel(sys.condition) || "Not set"} />}
        {!!fields.size && <SpecTile label={fields.size.label} value={sys.size || "Not set"} />}
        {!!sys.serial && <SpecTile label="Serial" value={sys.serial} mono />}
        <SpecTile
          label="Installed"
          value={sys.purchaseDate ? new Date(sys.purchaseDate).toLocaleDateString("en-US", { month: "short", year: "numeric" }) : "Not set"}
        />
        <SpecTile label="Purchase price" value={sys.purchasePrice != null ? money(sys.purchasePrice) : "Not set"} />
        <SpecTile label="Expected life" value={sys.expectedLifeYears != null ? `${sys.expectedLifeYears} yrs` : "Not set"} />
        <SpecTile label="Est. replacement" value={hasEstimate ? `${money(sys.replacementCost)} · ${replacementYear(sys)}` : "Not set"} />
        <SpecTile
          label="Warranty"
          value={warranty.status === "none" ? "Not set" : warranty.status === "active" ? "Active" : "Expired"}
          valueColor={warranty.status === "active" ? STATUS_COLOR.green : warranty.status === "expired" ? STATUS_COLOR.red : undefined}
        />
        <SpecTile
          label="Vendor registration"
          value={sys.warrantyRegistered ? "Registered" : "Not registered"}
          valueColor={sys.warrantyRegistered ? STATUS_COLOR.green : STATUS_COLOR.yellow}
        />
      </div>

      {plan && (
        <div className="rounded-xl p-3 mb-4" style={{ background: STATUS_BG.yellow, border: "1px solid #F0DDB3" }}>
          <div className="text-[11px]" style={{ color: STATUS_COLOR.yellow, fontWeight: 600 }}>Recommended savings</div>
          <div className="text-[15px]" style={{ color: STATUS_COLOR.yellow, fontWeight: 600 }}>{money(plan.monthly)}/mo toward replacement</div>
          <div className="text-[11.5px] mt-1" style={{ color: STATUS_COLOR.yellow }}>
            {plan.months === 1
              ? "Based on expected life, replacement is due now."
              : `Based on expected life: replacement due ${plan.year}, ${formatMonths(plan.months)} away.`}
          </div>
        </div>
      )}

      {warranties.length > 0 && (
        <>
          <div className="flex items-center gap-1.5 mb-1">
            <Shield size={13} color="#78716c" />
            <span className="text-[12px] font-semibold text-stone-500">Warranty details</span>
          </div>
          <div className="rounded-xl bg-white px-3 mb-4" style={{ border: "1px solid #E0E8D3" }}>
            {warranties.map((w) => (
              <LedgerRow
                key={w.id}
                label={w.type}
                sub={w.estimated ? "Estimated" : undefined}
                value={w.expirationDate ? `Expires ${new Date(w.expirationDate).toLocaleDateString("en-US", { month: "short", year: "numeric" })}` : "Not set"}
                valueColor={w.expirationDate && new Date(w.expirationDate) > TODAY ? STATUS_COLOR.green : STATUS_COLOR.red}
              />
            ))}
          </div>
        </>
      )}

      <div className="flex items-center gap-1.5 mb-1">
        <Clock size={13} color="#78716c" />
        <span className="text-[12px] font-semibold text-stone-500">Upcoming tasks</span>
      </div>
      <div className="rounded-xl bg-white px-3 mb-4" style={{ border: "1px solid #E0E8D3" }}>
        {tasks.length === 0 && <div className="py-3 text-[13px] text-stone-400">No tasks scheduled.</div>}
        {tasks.map((t) => (
          <LedgerRow
            key={t.id}
            label={t.title}
            wrap
            value={new Date(t.dueDate).toLocaleDateString("en-US", { month: "short", day: "numeric" })}
            onClick={onEditTask ? () => onEditTask(t) : undefined}
            chevron={!!onEditTask}
          />
        ))}
      </div>

      <div className="flex items-center gap-1.5 mb-1">
        <AlertTriangle size={13} color="#78716c" />
        <span className="text-[12px] font-semibold text-stone-500">Reported problems{problems.length > 0 ? ` (${problems.length})` : ""}</span>
      </div>
      <div className="rounded-xl bg-white px-3 mb-4" style={{ border: "1px solid #E0E8D3" }}>
        {problems.length === 0 && <div className="py-3 text-[13px] text-stone-400">No problems reported yet.</div>}
        {problems.map((p) => (
          <LedgerRow
            key={p.id}
            label={p.description}
            wrap
            sub={p.createdAt ? new Date(p.createdAt).toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" }) : undefined}
            value=""
            onClick={onOpenProblem ? () => onOpenProblem(p) : undefined}
            chevron={!!onOpenProblem}
          />
        ))}
      </div>

      <div className="flex items-center gap-1.5 mb-1">
        <FileText size={13} color="#78716c" />
        <span className="text-[12px] font-semibold text-stone-500">Documents</span>
      </div>
      <div className="rounded-xl bg-white px-3 mb-6" style={{ border: "1px solid #E0E8D3" }}>
        {documents.length === 0 && <div className="py-3 text-[13px] text-stone-400">No documents attached.</div>}
        {documents.map((d) => (
          <LedgerRow
            key={d.id}
            label={d.label}
            sub={d.type}
            value=""
            onClick={onEditDocument ? () => onEditDocument(d) : undefined}
            chevron={!!onEditDocument}
          />
        ))}
      </div>

      {showPhoto && photoViewerOpen && (
        <div
          className="fixed inset-0 flex items-center justify-center"
          style={{ background: "rgba(0,0,0,0.92)", zIndex: 60 }}
          onClick={() => setPhotoViewerOpen(false)}
        >
          <img src={sys.photoUrl} alt="" style={{ maxWidth: "92%", maxHeight: "70%", objectFit: "contain" }} />
          <button onClick={() => setPhotoViewerOpen(false)} aria-label="Close" style={{ position: "absolute", top: 20, right: 20 }}>
            <X size={24} color="white" />
          </button>
        </div>
      )}
    </div>
  );
}
