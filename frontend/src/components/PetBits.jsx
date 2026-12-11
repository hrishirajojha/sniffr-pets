import { Zap, Soup } from "lucide-react";
import { Paw } from "./Doodles";

export const PawSpinner = ({ size = 22, label = "loading", className = "" }) => (
  <div data-testid="paw-spinner" role="status" aria-label={label} className={`flex items-end gap-1.5 text-[var(--coral-ink)] ${className}`}>
    {[0, 1, 2, 3].map((i) => (
      <span key={i} className="paw-step" style={{ animationDelay: `${i * 0.18}s`, transform: `translateY(${i % 2 ? -6 : 0}px) rotate(${i % 2 ? 18 : -12}deg)` }}><Paw size={size} /></span>
    ))}
  </div>
);

export const PawDivider = ({ className = "" }) => (
  <div className={`flex items-center justify-center gap-2.5 text-[var(--text-muted)] opacity-60 ${className}`} aria-hidden="true">
    {Array.from({ length: 9 }).map((_, i) => <span key={i} style={{ transform: `translateY(${i % 2 ? -3 : 3}px) rotate(90deg)` }}><Paw size={13} /></span>)}
  </div>
);

export const SleepingPet = ({ size = 150, className = "" }) => (
  <div className={`relative ${className}`} style={{ width: size, height: size }} aria-hidden="true">
    <div className="absolute inset-[6%] bg-[var(--sky)]" style={{ borderRadius: "46% 54% 52% 48% / 52% 44% 56% 48%" }} />
    <svg viewBox="0 0 120 120" className="relative bob" width="100%" height="100%">
      <g style={{ filter: "drop-shadow(0 0 0 #fff)" }}>
        <path d="M22 84c0-20 18-34 40-34s38 12 38 28c0 10-8 16-20 16H36c-9 0-14-4-14-10z" fill="#F2B880" stroke="#fff" strokeWidth="5" />
        <path d="M30 70l4-14 10 9M52 61l-2-13 11 8" fill="#F2B880" stroke="#fff" strokeWidth="4" strokeLinejoin="round" />
        <circle cx="38" cy="76" r="15" fill="#F2B880" />
        <path d="M31 76q3 2.5 6 0M41 76q3 2.5 6 0" stroke="#3B2A25" strokeWidth="2.2" fill="none" strokeLinecap="round" />
        <ellipse cx="39" cy="82" rx="2.4" ry="1.6" fill="#3B2A25" />
        <path d="M98 84c8 0 10-8 4-12" stroke="#F2B880" strokeWidth="7" fill="none" strokeLinecap="round" />
      </g>
      <text x="66" y="40" fontFamily="Geist" fontSize="16" fill="#3B2A25" className="zzz">z</text>
      <text x="78" y="28" fontFamily="Geist" fontSize="12" fill="#3B2A25" className="zzz" style={{ animationDelay: ".6s" }}>z</text>
    </svg>
  </div>
);

export const BoneTag = ({ text }) => (
  <span data-testid="card-pet-id-tag" className="relative inline-flex items-center justify-center h-[24px] px-3.5 text-[9.5px] font-black tracking-wide text-[var(--text-on-accent)]" title="pet id">
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
      <path d="M12 4a7 7 0 0 1 9 5h58a7 7 0 1 1 9 6 7 7 0 1 1-9 6H21a7 7 0 1 1-9-6 7 7 0 0 1 0-11z" fill="#FFE9A8" stroke="#fff" strokeWidth="2" />
    </svg>
    <span className="relative">ID {text}</span>
  </span>
);

const Zzz = () => <span className="text-[9px] font-black leading-none">zzz</span>;
export const traitIcon = (t = "") => {
  const s = t.toLowerCase();
  if (/nap|sleep|cuddle|lazy|couch/.test(s)) return <Zzz />;
  if (/zoom|3am|chase|energy|run|car ride|bark/.test(s)) return <Zap size={11} strokeWidth={3} />;
  if (/food|treat|snack|eat|cheese|bowl|steal/.test(s)) return <Soup size={11} strokeWidth={3} />;
  return <Paw size={11} />;
};
