import { useState } from "react";
import { ChevronLeft, TriangleAlert, X, Loader2 } from "lucide-react";
import { PRIMARY, STATUS_COLOR, STATUS_BG, PLANS } from "../lib/constants.js";

const CONFIRM_WORD = "delete";

function deleteErrorText(err) {
  return err?.status === 401 ? "Your session expired. Sign out and back in, then try again."
    : err?.network ? "Couldn't reach the server. Check your connection and try again."
    : "Couldn't delete your account. Nothing was deleted - try again.";
}

// "3 systems, 12 tasks and 2 documents" - only the kinds the user has any of.
function summarize(counts) {
  const parts = [
    [counts.systems, "system"],
    [counts.tasks, "task"],
    [counts.expenses, "expense"],
    [counts.documents, "document"],
  ]
    .filter(([n]) => n > 0)
    .map(([n, word]) => `${n} ${word}${n === 1 ? "" : "s"}`);
  if (parts.length === 0) return "";
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} and ${parts[parts.length - 1]}`;
}

function Loss({ children }) {
  return (
    <div className="flex items-start gap-2 mb-2">
      <X size={14} color={STATUS_COLOR.red} className="flex-shrink-0 mt-0.5" />
      <div className="text-[14.5px] text-stone-800 flex-1" style={{ lineHeight: "18px" }}>{children}</div>
    </div>
  );
}

// Permanent account deletion. Two safeguards before the button works: a plain
// list of exactly what will be lost (including how much the user has saved,
// and any paid plan that will end), and a typed confirmation.
export default function DeleteAccountScreen({ email, plan, counts, onBack, onDelete }) {
  const [typed, setTyped] = useState("");
  const [deleting, setDeleting] = useState(false);
  const [error, setError] = useState("");

  const confirmed = typed.trim().toLowerCase() === CONFIRM_WORD;
  const planName = PLANS.find((p) => p.id === plan)?.name;
  const hasPaidPlan = !!plan && plan !== "free";
  const saved = summarize(counts);

  async function handleDelete() {
    if (!confirmed || deleting) return;
    setError("");
    setDeleting(true);
    try {
      await onDelete();
    } catch (err) {
      setError(deleteErrorText(err));
      setDeleting(false);
    }
  }

  return (
    <div>
      <button onClick={onBack} disabled={deleting} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Account
      </button>

      <div className="flex items-center gap-2 mb-1">
        <TriangleAlert size={20} color={STATUS_COLOR.red} />
        <div className="text-[19px] font-semibold text-stone-900">Delete your account</div>
      </div>
      {!!email && <div className="text-[14.5px] text-stone-500 mb-4">{email}</div>}

      <div className="rounded-xl p-3.5 mb-4" style={{ background: STATUS_BG.red }}>
        <div className="text-[15px] font-semibold mb-2.5" style={{ color: STATUS_COLOR.red }}>
          This is permanent and can&apos;t be undone.
        </div>
        <Loss>
          Your property profile{saved ? ` and everything you've saved: ${saved}` : " and everything you've saved"}.
        </Loss>
        <Loss>All the photos, receipts, warranty documents and manuals you uploaded.</Loss>
        <Loss>Your Ask Anything conversations.</Loss>
        {hasPaidPlan && (
          <Loss>
            {plan === "lifetime"
              ? `Your ${planName} plan ends with the account.`
              : `Your ${planName} subscription is cancelled right away, so you won't be billed again.`}
          </Loss>
        )}
        <div className="text-[13.5px] text-stone-600 mt-1" style={{ lineHeight: "17px" }}>
          We can&apos;t recover anything afterwards. You could create a new account with the same email, but it would start empty.
        </div>
      </div>

      <div className="text-[15px] text-stone-800 mb-1.5">
        To confirm, type <span className="font-bold">{CONFIRM_WORD}</span> below.
      </div>
      <input
        value={typed}
        onChange={(e) => setTyped(e.target.value)}
        disabled={deleting}
        placeholder={CONFIRM_WORD}
        autoCapitalize="none"
        autoCorrect="off"
        spellCheck={false}
        className="w-full px-3 py-2.5 rounded-lg text-[16px] mb-3"
        style={{ border: `1px solid ${confirmed ? STATUS_COLOR.red : "#E0E8D3"}`, background: "white" }}
      />

      {error && <div className="text-[13.5px] mb-3" style={{ color: STATUS_COLOR.red }}>{error}</div>}

      <button
        onClick={handleDelete}
        disabled={!confirmed || deleting}
        className="w-full py-3 rounded-lg flex items-center justify-center gap-2 mb-2 text-[15.5px] font-semibold text-white"
        style={{ background: STATUS_COLOR.red, opacity: confirmed && !deleting ? 1 : 0.4 }}
      >
        {deleting && <Loader2 size={15} className="animate-spin" />}
        {deleting ? "Deleting..." : "Permanently delete my account"}
      </button>

      <button
        onClick={onBack}
        disabled={deleting}
        className="w-full py-3 rounded-lg text-[15.5px] font-semibold mb-6"
        style={{ border: "1px solid #E0E8D3", background: "white", color: PRIMARY, opacity: deleting ? 0.4 : 1 }}
      >
        Keep my account
      </button>
    </div>
  );
}
