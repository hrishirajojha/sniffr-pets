import { useEffect, useRef, useState } from "react";
import { getHooks, ping } from "../lib/hooks";

export const getTreats = getHooks;

// 30 fixed places inside the jar, filled from the bottom up
const SLOTS = Array.from({ length: 30 }, (_, i) => {
  const row = Math.floor(i / 4), k = i % 4;
  return { left: 12 + k * 14.5 + (row % 2) * 4 + (((i * 37) % 5) - 2), bottom: 7 + row * 7.4 + (((i * 53) % 5) - 2), rot: ((i * 47) % 80) - 40 };
});

export const JarArt = ({ treats, size = 220, tag = true }) => (
  <div data-testid="jar-art" data-treats={Math.min(treats, 30)} className="relative shrink-0" style={{ width: size * 0.62, height: size }} aria-hidden="true">
    <img src="/art/prop-jar-empty.png" alt="" className="absolute inset-0 w-full h-full object-contain" />
    {SLOTS.slice(0, Math.max(0, Math.min(treats, 30))).map((s, i) => (
      <img key={i} data-testid="jar-treat" src="/art/prop-treat.png" alt="" className="absolute" style={{ width: "24%", left: `${s.left}%`, bottom: `${s.bottom}%`, transform: `rotate(${s.rot}deg)` }} />
    ))}
    {tag && treats > 30 && <span data-testid="jar-full-tag" className="tag absolute left-full ml-1 top-[42%] !min-h-0 !py-1 !px-2.5 whitespace-nowrap">30+</span>}
  </div>
);

const today = () => { const d = new Date(); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`; };
export const jarLine = (t) => {
  if (!t.treats) return "The jar is waiting. Sniff, chat or edit a profile today for a treat.";
  const have = `${t.treats} ${t.treats === 1 ? "treat" : "treats"} so far.`;
  return t.last && t.last !== today() ? `${have} Sniff, chat or edit a profile today for treat ${t.treats + 1}.` : `${have} Come back tomorrow for treat ${t.treats + 1}.`;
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
        <JarArt treats={t.treats} size={34} tag={false} /><span data-testid="treat-jar-count">{t.treats}</span>
      </button>
      {open && (
        <div data-testid="treat-jar-panel" className="panel fade-in absolute right-0 top-[60px] w-[300px] p-5 flex items-center gap-4 z-[70]">
          <JarArt treats={t.treats} size={130} />
          <p data-testid="treat-jar-text" className="text-[17px] leading-snug text-[var(--ink)]">{jarLine(t)}</p>
        </div>
      )}
    </div>
  );
};
