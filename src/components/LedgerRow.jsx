import { ChevronRight } from "lucide-react";
import { PRIMARY } from "../lib/constants.js";

// `chevron` adds the small arrow that marks a row as one that opens
// something. `wrap` lets the label wrap instead of truncating to one line
// (e.g. a task's name, which should never be cut off).
export default function LedgerRow({ label, sub, value, valueColor, onClick, chevron, wrap }) {
  const Wrapper = onClick ? "button" : "div";
  return (
    <Wrapper
      onClick={onClick}
      className="w-full flex items-baseline justify-between py-2.5 text-left"
      style={{ borderBottom: "1px solid #E7EEDB" }}
    >
      <div className="min-w-0 flex-1">
        <div className={`text-[13.5px] text-stone-800 ${wrap ? "" : "truncate"}`}>{label}</div>
        {sub && <div className="text-[11.5px] text-stone-400">{sub}</div>}
      </div>
      {!!value && (
        <div className="text-[13.5px] tabular-nums flex-shrink-0 pl-2" style={{ color: valueColor || PRIMARY, fontWeight: 600 }}>
          {value}
        </div>
      )}
      {!!chevron && <ChevronRight size={15} color="#B8B4A8" className="flex-shrink-0" style={{ marginLeft: 4, alignSelf: "center" }} />}
    </Wrapper>
  );
}
