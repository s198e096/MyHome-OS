import { useState } from "react";
import { ChevronLeft, Check } from "lucide-react";
import { PRIMARY, STATUS_COLOR, ACCENT_YELLOW, PLANS } from "../lib/constants.js";

export default function PlanScreen({ currentPlan, onBack, onSelectPlan, onManageBilling }) {
  const [loadingPlanId, setLoadingPlanId] = useState(null);
  const [error, setError] = useState("");

  async function handleSelect(planId) {
    setError("");
    setLoadingPlanId(planId);
    try {
      await onSelectPlan(planId);
    } catch {
      setError("Something went wrong. Try again.");
      setLoadingPlanId(null);
    }
  }

  async function handleManageBilling() {
    setError("");
    setLoadingPlanId("manage");
    try {
      await onManageBilling();
    } catch {
      setError("Something went wrong. Try again.");
      setLoadingPlanId(null);
    }
  }

  return (
    <div>
      <button onClick={onBack} className="flex items-center gap-1 mb-3 text-[15px] text-stone-500">
        <ChevronLeft size={16} /> Account
      </button>

      <div className="text-[19px] font-semibold text-stone-900 mb-1">Choose your plan</div>
      <div className="text-[14.5px] text-stone-500 mb-4">Switch or cancel anytime.</div>

      <div className="flex flex-col gap-3">
        {PLANS.map((plan) => {
          const isCurrent = currentPlan === plan.id;
          const isLoading = loadingPlanId === plan.id;
          return (
            <div
              key={plan.id}
              className="rounded-xl p-3.5"
              style={{
                background: plan.highlight ? ACCENT_YELLOW : "white",
                border: plan.highlight ? "none" : "1px solid #E0E8D3",
              }}
            >
              <div className="flex items-baseline justify-between mb-1">
                <div className="text-[17px] font-bold text-stone-900">{plan.name}</div>
                {plan.highlight && (
                  <div
                    className="text-[12px] font-semibold px-2 py-0.5 rounded-full"
                    style={{ background: PRIMARY, color: "white" }}
                  >
                    Best value
                  </div>
                )}
              </div>

              <div className="flex items-baseline gap-1 mb-2">
                <span className="text-[25px] font-bold" style={{ color: PRIMARY }}>{plan.price}</span>
                {plan.period && <span className="text-[13.5px] text-stone-500">{plan.period}</span>}
              </div>

              <div className="flex flex-col gap-1 mb-3">
                {plan.features.map((f) => (
                  <div key={f} className="flex items-center gap-1.5">
                    <Check size={13} color={STATUS_COLOR.green} />
                    <span className="text-[14.5px] text-stone-700">{f}</span>
                  </div>
                ))}
              </div>

              <button
                onClick={() => handleSelect(plan.id)}
                disabled={isCurrent || loadingPlanId !== null}
                className="w-full py-2 rounded-lg text-[15px] font-semibold"
                style={
                  isCurrent
                    ? { background: "#EFEDE6", color: "#9C978C" }
                    : { background: PRIMARY, color: "white", opacity: loadingPlanId && !isLoading ? 0.6 : 1 }
                }
              >
                {isCurrent ? "Current plan" : isLoading ? "Redirecting..." : "Choose plan"}
              </button>
            </div>
          );
        })}
      </div>

      {error && (
        <div className="text-[13.5px] text-center mt-3" style={{ color: STATUS_COLOR.red }}>
          {error}
        </div>
      )}

      {currentPlan !== "free" && (
        <button
          onClick={handleManageBilling}
          disabled={loadingPlanId !== null}
          className="w-full text-[14.5px] text-center mt-4"
          style={{ color: PRIMARY }}
        >
          {loadingPlanId === "manage" ? "Redirecting..." : "Manage billing"}
        </button>
      )}
    </div>
  );
}
