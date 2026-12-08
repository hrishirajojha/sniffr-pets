import { useMemo } from "react";
import { motion } from "framer-motion";
import { Sticker } from "./Sticker";
import { Paw, Bone, Arrow } from "./Doodles";
import { Footer } from "./Frame";

export const Confetti = ({ count = 26 }) => {
  const bits = useMemo(() => Array.from({ length: count }, (_, i) => ({
    left: Math.random() * 100, delay: Math.random() * 1.2, dur: 2.4 + Math.random() * 2, dx: (Math.random() - 0.5) * 120,
    spin: (Math.random() > 0.5 ? 1 : -1) * (200 + Math.random() * 500), bone: i % 3 === 0, size: 18 + Math.random() * 16,
    color: ["#fff", "#D7F55B", "#1A1714", "#fff"][i % 4],
  })), [count]);
  return (
    <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
      {bits.map((b, i) => (
        <div key={i} className="confetti" style={{ left: `${b.left}%`, animationDelay: `${b.delay}s`, animationDuration: `${b.dur}s`, "--dx": `${b.dx}px`, "--spin": `${b.spin}deg`, color: b.color }}>
          {b.bone ? <Bone size={b.size + 8} /> : <Paw size={b.size} />}
        </div>
      ))}
    </div>
  );
};

export const MatchScreen = ({ me, pet, onReport, onClose, onChat }) => (
  <motion.div data-testid="match-screen-overlay" className="fixed inset-0 z-50 bg-[var(--tomato)] text-white flex flex-col"
    initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
    <Confetti />
    <div className="relative flex-1 flex flex-col items-center justify-center px-6">
      <div className="f-mono text-xs text-white/80 mb-3">new match · {new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}</div>
      <h1 data-testid="match-screen-headline" className="f-display text-6xl text-center">
        it's a <span className="f-serif font-normal text-[var(--lime)] text-7xl">match</span>
      </h1>
      <div className="relative h-56 w-full mt-6">
        <motion.div className="absolute left-1/2 top-2" initial={{ x: -260, rotate: -30 }} animate={{ x: -150, rotate: -8 }}
          transition={{ type: "spring", stiffness: 520, damping: 14, delay: 0.15 }}>
          <Sticker testId="match-sticker-user" pet={me} size={165} bounce={false} />
        </motion.div>
        <motion.div className="absolute left-1/2 top-6" initial={{ x: 260, rotate: 30 }} animate={{ x: -15, rotate: 9 }}
          transition={{ type: "spring", stiffness: 520, damping: 14, delay: 0.15 }}>
          <Sticker testId="match-sticker-partner" pet={pet} size={165} bounce={false} />
        </motion.div>
      </div>
      <div className="relative mt-2 text-center">
        <span className="f-marker text-2xl text-[var(--ink)] bg-[var(--lime)] px-3 py-1 inline-block -rotate-3">they sniffed you back</span>
        <Arrow size={56} className="absolute -right-12 -top-10 text-white rotate-[200deg]" />
      </div>
      <p className="mt-4 text-sm font-bold text-white/90 text-center">{me.name} × {pet.name}</p>
    </div>
    <div className="relative px-6 pb-4 flex flex-col gap-3">
      <button data-testid="btn-say-hi" onClick={onChat} className="btn btn-lime w-full text-lg">say hi to {pet.name}'s human →</button>
      <div className="grid grid-cols-2 gap-3">
        <button data-testid="btn-view-compatibility" onClick={onReport} className="btn btn-paper text-sm">compatibility report</button>
        <button data-testid="btn-keep-sniffing" onClick={onClose} className="btn text-sm bg-transparent text-white border-white shadow-[3px_3px_0_#1A1714]">keep swiping</button>
      </div>
    </div>
    <Footer />
  </motion.div>
);
