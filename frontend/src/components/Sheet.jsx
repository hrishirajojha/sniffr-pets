import { X } from "lucide-react";
import { Modal } from "./Modal";

export const Sheet = ({ open, onClose, title, children, testId }) => (
  <Modal open={open} onClose={onClose} title={title} testId={testId} variant="sheet" z="z-40" className="px-5 pb-6 md:pt-4">
    <div className="flex items-center justify-between">
      <h3 className="f-display text-2xl">{title}</h3>
      <button data-testid="sheet-close-button" aria-label="close" onClick={onClose} className="min-tap rounded-full flex items-center justify-center hover:bg-[var(--paper)]"><X size={20} /></button>
    </div>
    <div className="mt-3">{children}</div>
  </Modal>
);
