import { PRIMARY } from "../lib/constants.js";

// "Continue without saving?" - asked when Back is pressed on a form that has
// unsaved changes (see lib/use-leave-guard.jsx). Yes leaves and drops the
// changes; No stays on the form. No is the filled button because it is the
// safe one: nothing is lost by choosing it.
export default function LeaveWithoutSavingModal({ visible, onYes, onNo }) {
  if (!visible) return null;
  return (
    <div
      className="fixed inset-0 flex items-center justify-center px-6"
      style={{ background: "rgba(0,0,0,0.45)", zIndex: 50 }}
      onClick={onNo}
    >
      <div
        className="w-full rounded-xl bg-white p-4"
        style={{ border: "1px solid #E0E8D3", maxWidth: 380 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="text-[17px] font-semibold text-stone-900 mb-1.5">Continue without saving?</div>
        <div className="text-[14.5px] text-stone-500 mb-4" style={{ lineHeight: "18px" }}>
          You have changes that haven&apos;t been saved. If you continue, they&apos;ll be lost.
        </div>
        <div className="flex gap-2">
          <button
            onClick={onYes}
            className="flex-1 py-2.5 rounded-lg text-center text-[15.5px] font-semibold text-stone-700"
            style={{ border: "1px solid #E0E8D3" }}
          >
            Yes
          </button>
          <button
            onClick={onNo}
            className="flex-1 py-2.5 rounded-lg text-center text-[15.5px] font-semibold text-white"
            style={{ background: PRIMARY }}
          >
            No
          </button>
        </div>
      </div>
    </div>
  );
}
