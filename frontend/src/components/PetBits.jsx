import { Zap, Soup } from "lucide-react";
import { Paw } from "./Doodles";

export const PawSpinner = ({ size = 22, label = "fetching", className = "" }) => (
  <div data-testid="paw-spinner" role="status" aria-label={label} className={`inline-flex items-center gap-2 text-[16px] text-[var(--ink-2)] ${className}`}>
    <img src="/art/prop-ball.png" alt="" style={{ width: Math.max(22, size * 1.3), height: Math.max(22, size * 1.3) }} className="object-contain" />fetching…
  </div>
);

export const PawDivider = ({ className = "" }) => <hr className={`hairline ${className}`} aria-hidden="true" />;

export const SleepingPet = ({ size = 160, className = "" }) => (
  <img src="/art/critter-white-cat-sleeping.png" alt="" aria-hidden="true" className={`object-contain ${className}`} style={{ width: size, height: size }} />
);

export const BoneTag = ({ text }) => (
  <span data-testid="card-pet-id-tag" className="relative inline-flex items-center justify-center h-[24px] px-3.5 text-[9.5px] font-black tracking-wide text-[var(--text-on-accent)]" title="pet id">
    <svg viewBox="0 0 100 30" preserveAspectRatio="none" className="absolute inset-0 w-full h-full" aria-hidden="true">
      <path d="M12 4a7 7 0 0 1 9 5h58a7 7 0 1 1 9 6 7 7 0 1 1-9 6H21a7 7 0 1 1-9-6 7 7 0 0 1 0-11z" fill="#FFE9A8" stroke="#fff" strokeWidth="2" />
    </svg>
    <span className="relative">ID {text}</span>
  </span>
);

const Zzz = () => <span className="text-[16px] font-black leading-none">zzz</span>;
export const traitIcon = (t = "") => {
  const s = t.toLowerCase();
  if (/nap|sleep|cuddle|lazy|couch/.test(s)) return <Zzz />;
  if (/zoom|3am|chase|energy|run|car ride|bark/.test(s)) return <Zap size={11} strokeWidth={3} />;
  if (/food|treat|snack|eat|cheese|bowl|steal/.test(s)) return <Soup size={11} strokeWidth={3} />;
  return <Paw size={11} />;
};
