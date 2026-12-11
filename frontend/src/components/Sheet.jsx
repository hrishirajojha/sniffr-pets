import { X } from "lucide-react";
import { Modal } from "./Modal";

export const Sheet = ({ open, onClose, title, children, testId }) => (
  <Modal open={open} onClose={onClose} title={title} testId={testId} variant="sheet" className="px-5 pb-6 md:pt-4">
    <div className="flex items-center justify-between">
      <h3 className="t-h3 !text-[28px]">{title}</h3>
      <button data-testid="sheet-close-button" aria-label="close" onClick={onClose} className="min-tap flex items-center justify-center bg-transparent border-0 cursor-pointer"><X size={20} /></button>
    </div>
    <div className="mt-3">{children}</div>
  </Modal>
);
