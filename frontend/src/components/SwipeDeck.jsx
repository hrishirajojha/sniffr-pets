import { forwardRef, useImperativeHandle, useState } from "react";
import { motion, useMotionValue, useTransform, animate } from "framer-motion";
import { PetCard } from "./PetCard";
import { Cross, Heart, Star } from "./Doodles";

const STAMPS = {
  sniff: { text: "SNIFF!", r: "-12deg", cls: "left-4 bg-[var(--accent)]", id: "marker-stamp-sniff" },
  pass: { text: "nope", r: "12deg", cls: "right-4 bg-[var(--sky)]", id: "marker-stamp-nope" },
  treat: { text: "TREAT!", r: "-5deg", cls: "left-1/2 -ml-[66px] bottom-32 top-auto bg-[var(--butter)]", id: "marker-stamp-treat" },
};

const Stamp = ({ kind, opacity, forced }) => {
  const s = STAMPS[kind];
  return (
    <motion.div data-testid={s.id} style={{ opacity: forced ? 1 : opacity, "--r": s.r, rotate: s.r }}
      className={`absolute top-7 z-20 pointer-events-none f-stamp text-[40px] leading-none px-5 py-2 rounded-[999px] text-[var(--text)] border-[5px] border-white shadow-soft ${s.cls} ${forced ? "stamp-slam" : ""}`}>
      {s.text}
    </motion.div>
  );
};

const SPRING = { type: "spring", stiffness: 320, damping: 12 };

export const TopCard = forwardRef(({ pet, onDone, onMore }, ref) => {
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const rotate = useTransform(x, [-240, 240], [-16, 16]);
  const skew = useTransform(x, [-240, 0, 240], [4, 0, -4]);
  const squash = useTransform(y, [-200, 0, 200], [0.96, 1, 1.02]);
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
  useImperativeHandle(ref, () => ({ fly, flip: () => !gone && setFlipped((f) => !f) }));

  const onDragEnd = (_, { offset, velocity }) => {
    if (offset.y < -110 && Math.abs(offset.x) < 110) return fly("treat");
    if (offset.x > 110 || velocity.x > 700) return fly("sniff");
    if (offset.x < -110 || velocity.x < -700) return fly("pass");
    animate(x, 0, SPRING);
    animate(y, 0, SPRING);
  };

  return (
    <motion.div data-testid="active-swipe-card" className="absolute inset-0 z-10 cursor-grab active:cursor-grabbing touch-none"
      style={{ x, y, rotate, skewY: skew, scaleY: squash }} drag={!gone} dragMomentum={false} dragElastic={1} onDragEnd={onDragEnd}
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

const ActBtn = ({ onClick, testId, label, className, children, disabled, onHover }) => (
  <button data-testid={testId} onClick={onClick} disabled={disabled} aria-label={label}
    onPointerEnter={() => onHover?.(true)} onPointerLeave={() => onHover?.(false)} onFocus={() => onHover?.(true)} onBlur={() => onHover?.(false)}
    className={`group flex flex-col items-center gap-1.5 disabled:opacity-40 min-tap`}>
    <span className={`btn !p-0 !min-h-0 text-[var(--text)] ${className}`}>
      {children}
    </span>
    <span className="text-[11px] font-extrabold text-[var(--text-muted)]">{label}</span>
  </button>
);

export const SwipeButtons = ({ onAction, disabled, onSniffHover }) => (
  <div className="flex items-end justify-center gap-6">
    <ActBtn testId="btn-swipe-nope" label="pass" disabled={disabled} onClick={() => onAction("pass")} className="btn-cobalt w-[64px] h-[64px]"><Cross size={26} /></ActBtn>
    <ActBtn testId="btn-swipe-treat" label="super treat" disabled={disabled} onClick={() => onAction("treat")} className="btn-lime w-[56px] h-[56px]"><Star size={25} filled /></ActBtn>
    <ActBtn testId="btn-swipe-sniff" label="sniff" disabled={disabled} onHover={onSniffHover} onClick={() => onAction("sniff")} className="btn-red w-[72px] h-[72px]"><Heart size={32} filled /></ActBtn>
  </div>
);
