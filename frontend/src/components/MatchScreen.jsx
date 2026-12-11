import { useRef, useState } from "react";
import { X } from "lucide-react";
import { PetFrame } from "./PetFrame";
import { PawsReach } from "./Patterns";
import { ShareDialog, cardFor } from "./share/StoryCard";
import { useDialogFocus } from "./Modal";
import { useMemo } from "react";
import { motion } from "framer-motion";
import { Paw, Bone, Heart } from "./Doodles";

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

export const MatchScreen = ({ me, pet, onReport, onClose, onChat }) => {
  const ref = useRef(null);
  const [card, setCard] = useState(false);
  useDialogFocus(true, ref, onClose);
  return (
    <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="it's a match" tabIndex={-1} data-testid="match-screen-overlay" className="fixed inset-0 z-[100] overflow-y-auto outline-none"
      style={{ background: "var(--blush)" }} initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <PawsReach size={150} />
      <button type="button" data-testid="match-close-btn" aria-label="close" onClick={onClose} className="absolute right-4 top-4 z-[2] btn btn-round !w-12 !h-12"><X size={20} /></button>
      <div className="relative z-[1] min-h-full flex flex-col items-center justify-center px-6 py-24 text-center">
        <div className="flex items-end justify-center">
          <PetFrame testId="match-sticker-user" pet={me} size="lg" style={{ "--pf-w": "min(300px, 40vw)", marginRight: "-6%" }} />
          <PetFrame testId="match-sticker-partner" pet={pet} size="lg" style={{ "--pf-w": "min(300px, 40vw)", marginBottom: "6%" }} />
        </div>
        <h1 data-testid="match-screen-headline" className="t-h1 mt-8">It's a <em>match</em>!</h1>
        <p className="caption mt-3">{me.name} × {pet.name}</p>
        <div className="mt-8 flex flex-wrap justify-center gap-3">
          <button data-testid="btn-say-hi" onClick={onChat} className="btn btn-red">say hi</button>
          <button data-testid="btn-make-our-card" onClick={() => setCard(true)} className="btn">make our card</button>
        </div>
        <div className="mt-4 flex gap-6">
          <button data-testid="btn-view-compatibility" onClick={onReport} className="btn-text">see report</button>
          <button data-testid="btn-keep-sniffing" onClick={onClose} className="btn-text">keep swiping</button>
        </div>
      </div>
      <ShareDialog card={card ? cardFor.match(me, pet) : null} open={card} onClose={() => setCard(false)} name="sniffr-match" />
    </motion.div>
  );
};
