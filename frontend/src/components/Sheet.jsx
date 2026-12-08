import { motion, AnimatePresence } from "framer-motion";
import { X } from "lucide-react";

export const Sheet = ({ open, onClose, title, children, testId }) => (
  <AnimatePresence>
    {open && (
      <motion.div className="fixed inset-0 z-40 flex flex-col justify-end md:justify-center md:items-center" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
        <button aria-label="close" className="absolute inset-0 bg-[var(--ink)]/40" onClick={onClose} />
        <motion.div data-testid={testId} role="dialog" aria-label={title} className="relative card-paper rounded-b-none md:rounded-[30px] md:w-[480px] px-5 pt-4 pb-6 max-h-[80%] overflow-y-auto"
          initial={{ y: 320 }} animate={{ y: 0 }} exit={{ y: 360 }} transition={{ type: "spring", stiffness: 380, damping: 32 }}>
          <div className="flex items-center justify-between">
            <h3 className="f-display text-2xl">{title}</h3>
            <button data-testid="sheet-close-button" aria-label="close" onClick={onClose} className="min-tap rounded-full flex items-center justify-center hover:bg-[var(--paper)]"><X size={20} /></button>
          </div>
          <div className="mt-3">{children}</div>
        </motion.div>
      </motion.div>
    )}
  </AnimatePresence>
);
