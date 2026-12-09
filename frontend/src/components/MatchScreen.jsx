import { useRef } from "react";
import { useDialogFocus } from "./Modal";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { Sticker } from "./Sticker";
import { Paw, Bone, Heart } from "./Doodles";
import { Footer } from "./Frame";

const COLORS = ["#FFFFFF", "#FFE9A8", "#C9EFD8", "#CFE8FF", "#FFD3C2"];

export const Confetti = ({ count = 28 }) => {
  const bits = useMemo(() => Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 1.2, dur: 2.6 + Math.random() * 2, dx: (Math.random() - 0.5) * 120,
    spin: (Math.random() > 0.5 ? 1 : -1) * (200 + Math.random() * 400), kind: i % 3, size: 16 + Math.random() * 14, color: COLORS[i % COLORS.length],
  })), [count]);
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      {bits.map((b, i) => (
        <div key={i} className="confetti" style={{ left: `${b.left}%`, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`, "--dx": `${b.dx}px`, "--spin": `${b.spin}deg`, color: b.color }}>
          {b.kind === 0 ? <Bone size={b.size + 8} /> : b.kind === 1 ? <Paw size={b.size} /> : <Heart size={b.size} filled />}
        </div>
      ))}
    </div>
  );
};

const spring = { type: "spring", stiffness: 320, damping: 14 };

export const MatchScreen = ({ me, pet, onReport, onClose, onChat }) => {
  const ref = useRef(null);
  useDialogFocus(true, ref, onClose);
  return (
  <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="it's a match" tabIndex={-1} data-testid="match-screen-overlay" className="fixed inset-0 z-[100] bg-[var(--accent)] text-[var(--text)] flex flex-col overflow-hidden"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <div className="absolute -left-24 -top-20 w-80 h-80 rounded-full bg-[var(--peach)] opacity-80 blur-2xl" aria-hidden="true" />
    <div className="absolute -right-24 bottom-24 w-96 h-96 rounded-full bg-[var(--peach)] opacity-70 blur-2xl" aria-hidden="true" />
    <Confetti />
    <div className="relative flex-1 flex flex-col items-center justify-center px-6 w-full max-w-[560px] mx-auto">
      <motion.h1 data-testid="match-screen-headline" className="f-display f-hero text-[58px] text-center" initial={{ scale: 0.6, opacity: 0 }} animate={{ scale: [0.6, 1.08, 1], opacity: 1 }} transition={{ duration: 0.6 }}>
        it's a match!
      </motion.h1>
      <div className="relative h-56 w-full mt-4">
        <motion.div className="absolute left-1/2 top-[38px] -translate-x-1/2" initial={{ scale: 0 }} animate={{ scale: [0, 1.25, 1] }} transition={{ delay: 0.55, duration: 0.5 }}>
          <Heart size={150} filled className="text-white opacity-90" />
        </motion.div>
        <motion.div className="absolute left-1/2 top-2" initial={{ x: -320, rotate: -30 }} animate={{ x: [-320, -138, -150], rotate: -8, scaleX: [1, 1, 0.9, 1] }}
          transition={{ ...spring, delay: 0.15 }}>
          <Sticker testId="match-sticker-user" pet={me} size={158} bounce={false} />
        </motion.div>
        <motion.div className="absolute left-1/2 top-6" initial={{ x: 320, rotate: 30 }} animate={{ x: [320, -22, -10], rotate: 9, scaleX: [1, 1, 0.9, 1] }}
          transition={{ ...spring, delay: 0.15 }}>
          <Sticker testId="match-sticker-partner" pet={pet} size={158} bounce={false} />
        </motion.div>
      </div>
      <motion.p className="f-marker text-[30px] mt-1 -rotate-2" initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.8 }}>they sniffed you back</motion.p>
      <p className="mt-1 text-sm font-extrabold">{me.name} × {pet.name}</p>
    </div>
    <motion.div className="relative px-6 pb-4 flex flex-col gap-3.5 w-full max-w-[560px] mx-auto" initial={{ y: 60, opacity: 0 }} animate={{ y: 0, opacity: 1 }} transition={{ ...spring, delay: 0.9 }}>
      <button data-testid="btn-say-hi" onClick={onChat} className="btn btn-paper w-full text-lg">say hi to {pet.name}'s human</button>
      <div className="grid grid-cols-2 gap-3">
        <button data-testid="btn-view-compatibility" onClick={onReport} className="btn btn-lime text-sm">see report</button>
        <button data-testid="btn-keep-sniffing" onClick={onClose} className="btn btn-red text-sm" style={{ "--ledge": "#D9604A", background: "#FFA391" }}>keep swiping</button>
      </div>
    </motion.div>
    <Footer />
  </motion.div>
);
};
