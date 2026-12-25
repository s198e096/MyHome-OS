import { useEffect, useState } from "react";
import { ChevronLeft } from "lucide-react";
import { REPORT_CATALOG } from "../lib/reports/catalog.js";
import { printReport } from "../lib/reports/generate.js";
import { createReportCheckoutSession, loadReportPurchases } from "../lib/db.js";
import ReportsSection from "../components/ReportsSection.jsx";

// Reached from Home's "Generate a House Report" action - buying/generating
// the two home report PDFs.
export default function HouseReportsScreen({ onBack, profile, systems, tasks, expenses, documents, warranties, furniture }) {
  const [purchases, setPurchases] = useState([]);
  // Per-report screen state: { busy, status, error, notice, paymentPending }
  // (`error` is something that went wrong, shown in red; `notice` is neutral.)
  const [ui, setUi] = useState({});
  const patch = (type, next) => setUi((u) => ({ ...u, [type]: { ...u[type], ...next } }));

  useEffect(() => {
    loadReportPurchases().then(setPurchases).catch(() => {});
  }, []);

  function activePurchase(type) {
    const now = Date.now();
    return purchases.find((p) => p.reportType === type && new Date(p.expiresAt).getTime() > now) || null;
  }

  const reports = REPORT_CATALOG.map((r) => ({ ...r, purchase: activePurchase(r.type), ...ui[r.type] }));

  async function refreshPurchases() {
    const list = await loadReportPurchases();
    setPurchases(list);
    return list;
  }

  async function handleBuy(type) {
    patch(type, { busy: true, status: "Opening checkout…", error: "", notice: "" });
    try {
      const url = await createReportCheckoutSession(type);
      // Full-page redirect to Stripe's hosted checkout, same as the Plan
      // upgrade flow - it sends the browser back here once paid.
      window.location.href = url;
    } catch (err) {
      patch(type, { busy: false, status: "", error: err?.message || "Couldn't start checkout. Try again." });
    }
  }

  async function handleRecheck(type) {
    patch(type, { busy: true, status: "Checking…", error: "", notice: "" });
    try {
      const list = await refreshPurchases();
      const paid = list.some((p) => p.reportType === type && new Date(p.expiresAt).getTime() > Date.now());
      patch(type, paid ? { paymentPending: false } : { notice: "Still nothing yet. Give it a minute and try again.", paymentPending: true });
    } catch {
      patch(type, { error: "Couldn't check. Try again." });
    } finally {
      patch(type, { busy: false, status: "" });
    }
  }

  async function handleGenerate(type) {
    patch(type, { busy: true, status: "Preparing…", error: "" });
    try {
      await printReport(type, { profile, systems, tasks, expenses, documents, warranties, furniture }, (status) => patch(type, { status }));
    } catch (err) {
      patch(type, { error: err?.message || "Couldn't create the report. Try again." });
    } finally {
      patch(type, { busy: false, status: "" });
    }
  }

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1 mb-3 text-[13px] text-stone-500">
        <ChevronLeft size={16} /> Account
      </button>

      <div className="text-[17px] font-semibold text-stone-900 mb-4">House Reports</div>

      <ReportsSection reports={reports} onBuy={handleBuy} onGenerate={handleGenerate} onRecheck={handleRecheck} />
    </div>
  );
}
