import { forwardRef, useImperativeHandle, useState } from "react";
import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { PetCard } from "./PetCard";
import { Cross, Heart, Star } from "./Doodles";

const STAMPS = {
  sniff: { text: "SNIFF", r: "-14deg", cls: "left-5 text-[var(--tomato)] border-[var(--tomato)]", id: "marker-stamp-sniff" },
  pass: { text: "NOPE", r: "14deg", cls: "right-5 text-[var(--ink)] border-[var(--ink)]", id: "marker-stamp-nope" },
  treat: { text: "TREAT!", r: "-6deg", cls: "left-1/2 -ml-[70px] bottom-28 top-auto text-[var(--cobalt)] border-[var(--cobalt)] bg-[var(--lime)]", id: "marker-stamp-treat" },
};

const Stamp = ({ kind, opacity, forced }) => {
  const s = STAMPS[kind];
  return (
    <motion.div data-testid={s.id} style={{ opacity: forced ? 1 : opacity, "--r": s.r, rotate: s.r }}
      className={`absolute top-8 z-20 pointer-events-none f-stamp text-[44px] leading-none px-3 py-1 border-[5px] rounded-xl ${s.cls} ${forced ? "stamp-slam" : ""}`}>
      {s.text}
    </motion.div>
  );
};

const SPRING = { type: "spring", stiffness: 420, damping: 20 };

export const TopCard = forwardRef(({ pet, onDone, onMore }, ref) => {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-18, 18]);
  const sniffO = useTransform(x, [25, 110], [0, 1]);
  const nopeO = useTransform(x, [-110, -25], [1, 0]);
  const treatO = useTransform(y, [-130, -35], [1, 0]);
  const [flipped, setFlipped] = useState(false);
  const [forced, setForced] = useState(null);
  const [gone, setGone] = useState(false);

  const fly = async (action) => {
    if (gone) return;
    setGone(true);
    setForced(action);
    await new Promise((r) => setTimeout(r, 260));
    const to = action === "pass" ? [-560, 60] : action === "sniff" ? [560, 60] : [0, -900];
    await Promise.all([animate(x, to[0], { duration: 0.38, ease: [0.4, 0, 1, 1] }), animate(y, to[1], { duration: 0.38, ease: [0.4, 0, 1, 1] })]);
    onDone(action);
  };
  useImperativeHandle(ref, () => ({ fly }));

  const onDragEnd = (_, { offset, velocity }) => {
    if (offset.y < -110 && Math.abs(offset.x) < 110) return fly("treat");
    if (offset.x > 110 || velocity.x > 700) return fly("sniff");
    if (offset.x < -110 || velocity.x < -700) return fly("pass");
    animate(x, 0, SPRING);
    animate(y, 0, SPRING);
  };

  return (
    <motion.div data-testid="active-swipe-card" className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing touch-none"
      style={{ x, y, rotate }} drag={!gone} dragMomentum={false} dragElastic={1} onDragEnd={onDragEnd}
      onTap={() => !gone && setFlipped((f) => !f)} initial={{ scale: 0.94, y: 16 }} animate={{ scale: 1, y: 0 }} transition={SPRING}>
      <button data-testid="card-flip-toggle-button" className="sr-only" onClick={() => setFlipped((f) => !f)}>flip card</button>
      <Stamp kind="sniff" opacity={sniffO} forced={forced === "sniff"} />
      <Stamp kind="pass" opacity={nopeO} forced={forced === "pass"} />
      <Stamp kind="treat" opacity={treatO} forced={forced === "treat"} />
      <PetCard pet={pet} flipped={flipped} onMore={onMore} />
    </motion.div>
  );
});

export const UnderCard = ({ pet }) => (
  <div className="absolute inset-0 scale-[.94] translate-y-4 rotate-[2deg] opacity-90 pointer-events-none"><PetCard pet={pet} /></div>
);

const ActBtn = ({ onClick, testId, label, className, children, disabled }) => (
  <button data-testid={testId} onClick={onClick} disabled={disabled} aria-label={label}
    className={`group flex flex-col items-center gap-1 disabled:opacity-40 min-tap`}>
    <span className={`flex items-center justify-center rounded-full border-2 border-[var(--ink)] shadow-[3px_3px_0_#1A1714] transition-transform duration-150 group-hover:-translate-y-0.5 group-hover:rotate-[-6deg] group-active:translate-y-0.5 group-active:scale-90 ${className}`}>
      {children}
    </span>
    <span className="f-mono text-[10px] font-medium">{label}</span>
  </button>
);

export const SwipeButtons = ({ onAction, disabled }) => (
  <div className="flex items-end justify-center gap-6">
    <ActBtn testId="btn-swipe-nope" label="pass" disabled={disabled} onClick={() => onAction("pass")} className="w-[60px] h-[60px] bg-[var(--tomato)] text-[var(--card)]"><Cross size={26} /></ActBtn>
    <ActBtn testId="btn-swipe-treat" label="super treat" disabled={disabled} onClick={() => onAction("treat")} className="w-[52px] h-[52px] bg-[var(--cobalt)] text-[var(--card)]"><Star size={24} filled /></ActBtn>
    <ActBtn testId="btn-swipe-sniff" label="sniff" disabled={disabled} onClick={() => onAction("sniff")} className="w-[60px] h-[60px] bg-[var(--lime)] text-[var(--ink)]"><Heart size={28} filled /></ActBtn>
  </div>
);
