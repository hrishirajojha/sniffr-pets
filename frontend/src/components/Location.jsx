import { useEffect, useRef, useState } from "react";
import { Modal } from "./Modal";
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
  const [blocked, setBlocked] = useState(false);
  const [q, setQ] = useState("");
  const [busy, setBusy] = useState(false);
  const input = useRef(null);
  useEffect(() => {
    if (!open) return;
    setTyping(false); setBlocked(false); setQ(""); setBusy(false);
    navigator.permissions?.query({ name: "geolocation" }).then((st) => { if (st.state === "denied") { setBlocked(true); setTyping(true); } }).catch(() => {});
  }, [open]);
  useEffect(() => { if (typing && open) setTimeout(() => input.current?.focus(), 60); }, [typing, open]);
  const run = async (fn, okMsg) => {
    setBusy(true);
    try { const a = await fn(); if (okMsg) toast(okMsg(a)); onDone?.(a); }
    catch (e) {
      if (e?.code === 1) { setBlocked(true); setTyping(true); }
      else toast.error(errMsg(e, "couldn't find you. try typing your area."));
      if (e?.code) setTyping(true);
    }
    setBusy(false);
  };
  const skip = () => run(() => locateBy({}), (a) => `showing pets around ${a.area}`).finally(() => onClose?.());
  return (
    <Modal open={open} onClose={onClose} title="find pets near you" testId="location-permission-card" variant="center" className="px-6 pt-6 pb-5 text-center">
      <DogPin />
      <h2 className="f-display f-hero text-[28px] mt-2">find pets near you for playdates?</h2>
      <p className="text-[13px] font-bold text-[var(--text-muted)] mt-2">we only keep a rough ~1 km area. nobody ever sees your exact spot or address.</p>
      <div className="flex flex-col gap-2.5 mt-5">
        <button data-testid="btn-location-use-gps" onClick={() => run(askArea)} disabled={busy} className="btn btn-red w-full"><MapPin size={18} />use my location</button>
        {blocked && <p data-testid="location-blocked-note" role="status" className="text-[13px] font-extrabold text-[var(--coral-ink)]">location is blocked in your browser settings. type your area instead</p>}
        {!typing ? (
          <button data-testid="btn-location-type-city" onClick={() => setTyping(true)} disabled={busy} className="btn btn-paper w-full">type my city / pincode instead</button>
        ) : (
          <form className="flex gap-2" onSubmit={(e) => { e.preventDefault(); if (q.trim()) run(() => locateBy({ query: q.trim() })); }}>
            <input ref={input} data-testid="location-city-input" value={q} onChange={(e) => setQ(e.target.value)} maxLength={80} placeholder="city, area or pincode" aria-label="city, area or pincode" className="field flex-1" />
            <button data-testid="btn-location-city-submit" type="submit" disabled={busy} aria-label="search" className="btn btn-red !px-4"><Search size={18} /></button>
          </form>
        )}
      </div>
      {busy && <div className="pt-4 flex justify-center"><PawSpinner label="finding your area" /></div>}
      <button data-testid="btn-location-skip" onClick={skip} disabled={busy} className="min-h-[44px] mt-2 text-[13px] font-extrabold text-[var(--text-muted)] underline underline-offset-4">not now</button>
    </Modal>
  );
};
