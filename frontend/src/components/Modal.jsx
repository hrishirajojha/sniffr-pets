import { useEffect, useRef } from "react";
import { createPortal } from "react-dom";
import { AnimatePresence, motion, useDragControls } from "framer-motion";

const FOCUSABLE = 'a[href], button:not([disabled]), input:not([disabled]), textarea:not([disabled]), select:not([disabled]), [tabindex]:not([tabindex="-1"])';
const SPRING = { type: "spring", stiffness: 360, damping: 30 };

const STACK = [];
export const useDialogFocus = (open, ref, onClose) => {
  useEffect(() => {
    if (!open) return undefined;
    const me = {};
    STACK.push(me);
    const opener = document.activeElement;
    const t = setTimeout(() => {
      const el = ref.current;
      if (!el || el.contains(document.activeElement)) return;
      const auto = el.querySelector("[autofocus], [data-autofocus]");
      (auto || el.querySelector(FOCUSABLE) || el).focus();
    }, 40);
    const onKey = (e) => {
      const el = ref.current;
      if (!el || STACK[STACK.length - 1] !== me) return;
      if (e.key === "Escape") { e.stopPropagation(); onClose?.(); return; }
      if (e.key !== "Tab") return;
      const items = [...el.querySelectorAll(FOCUSABLE)].filter((n) => n.offsetParent !== null);
      if (!items.length) { e.preventDefault(); return; }
      const first = items[0], last = items[items.length - 1];
      if (e.shiftKey && (document.activeElement === first || !el.contains(document.activeElement))) { e.preventDefault(); last.focus(); }
      else if (!e.shiftKey && (document.activeElement === last || !el.contains(document.activeElement))) { e.preventDefault(); first.focus(); }
    };
    document.addEventListener("keydown", onKey, true);
    return () => { clearTimeout(t); STACK.splice(STACK.indexOf(me), 1); document.removeEventListener("keydown", onKey, true); if (opener && opener.focus && document.contains(opener)) opener.focus(); };
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
};

// variant "sheet": bottom sheet on mobile, centred on md+; "center": centred card everywhere
export const Modal = ({ open, onClose, title, testId, variant = "sheet", className = "", z = "z-[100]", children }) => {
  const ref = useRef(null);
  const drag = useDragControls();
  useDialogFocus(open, ref, onClose);
  const sheet = variant === "sheet";
  return createPortal(
    <AnimatePresence>
      {open && (
        <motion.div className={`fixed inset-0 ${z} flex ${sheet ? "flex-col justify-end md:justify-center md:items-center" : "items-center justify-center p-4"}`}
          initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
          <button type="button" tabIndex={-1} aria-label="close" data-testid={testId ? `${testId}-backdrop` : undefined} className="modal-backdrop absolute inset-0" onClick={onClose} />
          <motion.div ref={ref} data-testid={testId} role="dialog" aria-modal="true" aria-label={title} tabIndex={-1}
            className={`relative card-paper outline-none overflow-y-auto overscroll-contain ${sheet ? "w-full rounded-b-none md:rounded-[30px] md:w-[480px] max-h-[88dvh] md:max-h-[85vh]" : "w-full max-w-[440px] max-h-[90dvh]"} ${className}`}
            initial={sheet ? { y: 380 } : { scale: 0.86, y: 30 }} animate={sheet ? { y: 0 } : { scale: 1, y: 0 }} exit={sheet ? { y: 420 } : { scale: 0.9, y: 24, opacity: 0 }} transition={SPRING}
            drag={sheet ? "y" : false} dragControls={drag} dragListener={false} dragConstraints={{ top: 0, bottom: 0 }} dragElastic={{ top: 0, bottom: 0.6 }}
            onDragEnd={(_, info) => { if (sheet && (info.offset.y > 110 || info.velocity.y > 600)) onClose?.(); }}>
            {sheet && <div data-testid="sheet-drag-handle" onPointerDown={(e) => drag.start(e)} className="md:hidden flex justify-center pt-2.5 pb-2 cursor-grab touch-none" aria-hidden="true"><span className="w-11 h-1.5 rounded-full bg-[var(--border)]" /></div>}
            {children}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>,
    document.body,
  );
};
