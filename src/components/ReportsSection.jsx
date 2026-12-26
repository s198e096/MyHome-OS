import { Home, ShieldCheck, Check, RefreshCw, Loader2 } from "lucide-react";
import { PRIMARY, STATUS_COLOR } from "../lib/constants.js";
import { priceLabel, REPORT_ACCESS_DAYS } from "../lib/reports/catalog.js";

const ICONS = { home_sale: Home, insurance_inventory: ShieldCheck };

const expiryLabel = (iso) => new Date(iso).toLocaleDateString("en-US", { month: "short", day: "numeric" });

function ReportCard({ report, onBuy, onGenerate, onRecheck }) {
  const Icon = ICONS[report.type] || Home;
  const { purchase, busy, status, error, notice, paymentPending } = report;

  return (
    <div className="rounded-xl bg-white p-3" style={{ border: "1px solid #E0E8D3" }}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2.5 flex-1 min-w-0">
          <div className="rounded-lg flex items-center justify-center flex-shrink-0" style={{ width: 34, height: 34, background: "#F5F8F0" }}>
            <Icon size={17} color={PRIMARY} />
          </div>
          <div className="flex-1 min-w-0">
            <div className="text-[16px] font-semibold text-stone-900">{report.title}</div>
            <div className="text-[13px] text-stone-500">{report.tagline}</div>
          </div>
        </div>
        {!purchase && (
          <div className="rounded-full px-2.5 py-1 flex-shrink-0" style={{ background: "#EAF3DE" }}>
            <span className="text-[13.5px] font-bold" style={{ color: "#3B6D11" }}>{priceLabel(report)}</span>
          </div>
        )}
      </div>

      <div className="mt-2.5 flex flex-col gap-1">
        {report.highlights.map((line) => (
          <div key={line} className="flex items-start gap-1.5">
            <Check size={12} color="#3B6D11" className="flex-shrink-0 mt-0.5" />
            <span className="flex-1 text-[13px] text-stone-600">{line}</span>
          </div>
        ))}
      </div>

      <button
        onClick={purchase ? onGenerate : onBuy}
        disabled={busy}
        className="w-full py-2.5 rounded-lg flex items-center justify-center gap-2 mt-3 text-[15.5px] font-semibold text-white"
        style={{ background: PRIMARY, opacity: busy ? 0.7 : 1 }}
      >
        {busy && <Loader2 size={15} className="animate-spin" />}
        {busy ? status || "Working…" : purchase ? "Generate PDF" : `Buy report · ${priceLabel(report)}`}
      </button>

      {purchase && !busy && (
        <div className="text-[12.5px] text-stone-400 mt-1.5 text-center">
          Purchased · generate and re-download as often as you like until {expiryLabel(purchase.expiresAt)} ({REPORT_ACCESS_DAYS} days)
        </div>
      )}
      {error && <div className="text-[13.5px] mt-2" style={{ color: STATUS_COLOR.red }}>{error}</div>}
      {notice && !busy && <div className="text-[13.5px] mt-2 text-stone-500">{notice}</div>}
      {paymentPending && !busy && (
        <button
          onClick={onRecheck}
          className="flex items-center gap-1.5 mt-2 px-3 py-1.5 rounded-full bg-white text-[13.5px] font-semibold"
          style={{ border: `1px solid ${PRIMARY}`, color: PRIMARY }}
        >
          <RefreshCw size={12} /> I&apos;ve paid — check again
        </button>
      )}
    </div>
  );
}

export default function ReportsSection({ reports, onBuy, onGenerate, onRecheck }) {
  return (
    <>
      <div className="text-[13.5px] font-semibold text-stone-500 mb-1">Reports</div>
      <div className="flex flex-col gap-3 mb-4">
        {reports.map((r) => (
          <ReportCard
            key={r.type}
            report={r}
            onBuy={() => onBuy(r.type)}
            onGenerate={() => onGenerate(r.type)}
            onRecheck={() => onRecheck(r.type)}
          />
        ))}
      </div>
    </>
  );
}
