import { useEffect, useLayoutEffect, useRef, useState } from "react";

// Desktop replacement for the mobile action-sheet pattern (ActionMenuModal /
// SelectModal): a small menu anchored to the element that opened it, instead
// of a box centered on the whole screen. Mounts off-screen first so its
// real height can be measured, then positions itself (flipping above the
// anchor if there isn't room below) before paint - no visible jump.
export default function AnchoredMenu({ open, anchorEl, onClose, align = "end", width = 280, label, children }) {
  const menuRef = useRef(null);
  const [pos, setPos] = useState({ top: -9999, left: -9999 });

  useLayoutEffect(() => {
    if (!open || !anchorEl || !menuRef.current) return;
    const r = anchorEl.getBoundingClientRect();
    const spacing = 8;
    const menuHeight = menuRef.current.offsetHeight;
    let left = align === "start" ? r.left : r.right - width;
    left = Math.max(12, Math.min(left, window.innerWidth - width - 12));
    let top = r.bottom + spacing;
    if (menuHeight && top + menuHeight > window.innerHeight - 12) {
      top = Math.max(12, r.top - spacing - menuHeight);
    }
    setPos({ top, left });
  }, [open, anchorEl, align, width, children]);

  useEffect(() => {
    if (!open) return;
    function onKeyDown(e) {
      if (e.key === "Escape") {
        e.stopPropagation();
        onClose();
      }
    }
    function onPointerDown(e) {
      if (menuRef.current?.contains(e.target) || anchorEl?.contains(e.target)) return;
      onClose();
    }
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("mousedown", onPointerDown, true);
    return () => {
      document.removeEventListener("keydown", onKeyDown, true);
      document.removeEventListener("mousedown", onPointerDown, true);
    };
  }, [open, onClose, anchorEl]);

  useEffect(() => {
    if (!open) return;
    menuRef.current?.querySelector('[role="menuitem"]')?.focus();
  }, [open]);

  if (!open) return null;

  return (
    <div
      ref={menuRef}
      role="menu"
      aria-label={label}
      className="anchored-menu"
      style={{ top: pos.top, left: pos.left, width }}
      onBlurCapture={(e) => {
        if (!menuRef.current?.contains(e.relatedTarget)) onClose();
      }}
    >
      {children}
    </div>
  );
}
