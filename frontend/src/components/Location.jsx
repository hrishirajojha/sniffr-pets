import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { MapPin, Search } from "lucide-react";
import { toast } from "sonner";
import { askArea, locateBy } from "../lib/theme";
import { errMsg } from "../lib/api";
import { PawSpinner } from "./PetBits";

const DogPin = () => (
  <svg viewBox="0 0 160 120" className="w-[170px] mx-auto" aria-hidden="true">
    <ellipse cx="80" cy="108" rx="62" ry="8" fill="var(--mint)" />
    <g className="bob">
      <path d="M112 24c-12 0-21 9-21 21 0 16 21 38 21 38s21-22 21-38c0-12-9-21-21-21z" fill="#FF8A73" stroke="#fff" strokeWidth="4" />
      <circle cx="112" cy="45" r="8" fill="#fff" />
    </g>
    <g>
      <path d="M22 98c0-18 14-30 32-30s30 10 30 24c0 8-6 12-16 12H34c-8 0-12-2-12-6z" fill="#E9B27E" stroke="#fff" strokeWidth="4" />
      <path d="M58 72c4-14 18-20 30-14 6 3 8 9 6 14l-6 4c-8 2-20 6-30-4z" fill="#E9B27E" stroke="#fff" strokeWidth="4" />
      <path d="M64 64c-6-8-14-8-16-2 2 8 8 10 14 10z" fill="#B97D4B" />
      <circle cx="80" cy="64" r="2.6" fill="#3B2A25" />
      <ellipse cx="95" cy="70" rx="4" ry="3" fill="#3B2A25" />
      <path d="M100 64q4-2 6 1M101 70q5 0 6 3" stroke="#3B2A25" strokeWidth="2" fill="none" strokeLinecap="round" className="zzz" />
      <path d="M24 92c-10-2-14-10-10-16" stroke="#E9B27E" strokeWidth="7" fill="none" strokeLinecap="round" className="dog-tail wag" />
    </g>
  </svg>
);

export const LocationCard = ({ open, onDone, onClose }) => {
  const [typing, setTyping] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const run = async (fn, okMsg) => {
    setBusy(true);
    try { const a = await fn(); if (okMsg) toast(okMsg(a)); onDone?.(a); }
    catch (e) { toast.error(e?.code === 1 ? "no worries. type your city or pincode instead." : errMsg(e, "couldn't find you. try typing your city.")); if (e?.code === 1) setTyping(true); }
    setBusy(false);
  };
  const skip = () => run(() => locateBy({}), (a) => `showing pets around ${a.area}`).finally(() => onClose?.());
  return (
    <AnimatePresence>
      {open && (
        <motion.div className="fixed inset-0 z-50 flex items-center justify-center p-4" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
          <div className="absolute inset-0 bg-[rgba(27,20,18,.45)]" />
          <motion.div data-testid="location-permission-card" role="dialog" aria-label="find pets near you" className="relative card-paper w-full max-w-[420px] px-6 pt-6 pb-5 text-center"
            initial={{ scale: 0.85, y: 30 }} animate={{ scale: 1, y: 0 }} exit={{ scale: 0.9, y: 20 }} transition={{ type: "spring", stiffness: 340, damping: 22 }}>
            <DogPin />
            <h2 className="f-display text-[30px] mt-2">find pets near you for playdates?</h2>
            <p className="text-[13px] font-bold text-[var(--muted)] mt-2">we only keep a rough ~1 km area. nobody ever sees your exact spot or address.</p>
            {busy ? <div className="py-6 flex justify-center"><PawSpinner label="finding your area" /></div> : !typing ? (
              <div className="flex flex-col gap-2.5 mt-5">
                <button data-testid="btn-location-use-gps" onClick={() => run(askArea)} className="btn btn-red w-full"><MapPin size={18} />use my location</button>
                <button data-testid="btn-location-type-city" onClick={() => setTyping(true)} className="btn btn-paper w-full">type my city / pincode instead</button>
              </div>
            ) : (
              <form className="mt-5 flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) run(() => locateBy({ query: q.trim() })); }}>
                <input data-testid="location-city-input" autoFocus value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} placeholder="city or pincode" aria-label="city or pincode" className="field flex-1" />
                <button data-testid="btn-location-city-submit" type="submit" aria-label="search" className="btn btn-red !px-4"><Search size={18} /></button>
              </form>
            )}
            {!busy && <button data-testid="btn-location-skip" onClick={skip} className="min-h-[44px] mt-2 text-[13px] font-extrabold text-[var(--muted)] underline underline-offset-4">not now</button>}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
};
