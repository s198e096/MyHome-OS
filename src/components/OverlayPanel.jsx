import { useEffect, useRef } from "react";
import { X } from "lucide-react";

const FOCUSABLE = 'a[href], button:not([disabled]), textarea, input, select, [tabindex]:not([tabindex="-1"])';

// Home's desktop chrome for a pushed screen: a right-anchored panel over a
// dimmed (still-visible) binder, instead of the legacy mobile app-shell.
// Each screen's own content and back-link are unchanged - this only adds
// the keyboard/focus handling a modal needs (trap, Escape, return focus),
// since every screen in here already supplies its own visible "back" exit.
export default function OverlayPanel({ open, onClose, wide, label, children }) {
  const panelRef = useRef(null);
  const openerRef = useRef(null);

  useEffect(() => {
    if (!open) return;
    openerRef.current = document.activeElement;
    const panel = panelRef.current;
    const focusable = panel?.querySelectorAll(FOCUSABLE);
    (focusable?.[0] || panel)?.focus();

    function onKeyDown(e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
        return;
      }
      if (e.key !== "Tab" || !panel) return;
      const items = panel.querySelectorAll(FOCUSABLE);
      if (!items.length) return;
      const first = items[0];
      const last = items[items.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    document.addEventListener("keydown", onKeyDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      openerRef.current?.focus?.();
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div className="overlay-panel-backdrop" onClick={onClose}>
      <div
        ref={panelRef}
        className={`overlay-panel${wide ? " overlay-panel-wide" : ""}`}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        onClick={(e) => e.stopPropagation()}
      >
        <button onClick={onClose} aria-label="Close" className="overlay-panel-close">
          <X size={18} color="#78716c" />
        </button>
        <div className="overlay-panel-content">{children}</div>
      </div>
    </div>
  );
}
