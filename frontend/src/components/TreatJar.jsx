import { useEffect, useRef, useState } from "react";
import { getHooks, ping } from "../lib/hooks";

export const getTreats = getHooks;

export const JarArt = ({ treats, size = 220 }) => {
  const n = Math.round((Math.min(treats, 30) / 30) * 14);
  return (
    <div className="relative shrink-0" style={{ width: size * 0.62, height: size }} aria-hidden="true">
      <img src="/art/prop-jar-empty.png" alt="" className="absolute inset-0 w-full h-full object-contain" />
      {Array.from({ length: n }).map((_, i) => (
        <img key={i} src="/art/prop-treat.png" alt="" className="absolute" style={{ width: "34%", left: `${14 + (i % 3) * 20 + (Math.floor(i / 3) % 2) * 6}%`, bottom: `${6 + Math.floor(i / 3) * 12}%`, transform: `rotate(${(i * 47) % 70 - 35}deg)` }} />
      ))}
    </div>
  );
};

export const TreatJar = () => {
  const [t, setT] = useState(getHooks());
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    const on = () => setT(getHooks());
    window.addEventListener("sniffr-treats", on);
    if (!window.__sniffrPinged) { window.__sniffrPinged = true; ping(); }
    const out = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    document.addEventListener("pointerdown", out);
    return () => { window.removeEventListener("sniffr-treats", on); document.removeEventListener("pointerdown", out); };
  }, []);
  return (
    <div ref={box} className="relative">
      <button type="button" data-testid="treat-jar-button" className="jar-btn" aria-expanded={open} aria-label={`treat jar: ${t.treats} treats`} onClick={() => setOpen((o) => !o)}>
        <img src="/art/prop-jar-empty.png" alt="" /><span data-testid="treat-jar-count">{t.treats}</span>
      </button>
      {open && (
        <div data-testid="treat-jar-panel" className="panel fade-in absolute right-0 top-[52px] w-[280px] p-5 flex items-center gap-4 z-[70]">
          <JarArt treats={t.treats} size={120} />
          <p data-testid="treat-jar-text" className="text-[16px] leading-snug text-[var(--ink)]">{t.streak > 0 ? `${t.streak}-day streak. Come back tomorrow for treat ${t.treats + 1}.` : "The jar is waiting. Sniff, chat or edit a profile today for a treat."}</p>
        </div>
      )}
    </div>
  );
};
