import { useRef, useState } from "react";
import { X } from "lucide-react";
import { motion } from "framer-motion";
import { PetFrame } from "./PetFrame";
import { ShareDialog, cardFor } from "./share/StoryCard";
import { useDialogFocus } from "./Modal";
import { useWidth } from "./Frame";
import { Peek } from "./Kit";

// hand-drawn legs reaching in from the edges only: same size, evenly spaced, a slight tilt, never under the card
const tilt = (i) => ((Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * 20 - 10);
const TURN = { top: 180, bottom: 0, left: 90, right: -90 };
const FROM = { top: { y: -20 }, bottom: { y: 20 }, left: { x: -20 }, right: { x: 20 } };
const MatchLegs = ({ size, phone }) => {
  const len = size * 1.3, wide = len * 0.42;
  const sides = phone ? [["top", 5], ["bottom", 5]] : [["top", 7], ["bottom", 7], ["left", 3], ["right", 3]];
  return (
    <div data-testid="match-legs" aria-hidden="true" className="absolute inset-0 pointer-events-none overflow-hidden">
      {sides.map(([side, n], s) => {
        const flat = side === "top" || side === "bottom";
        const box = flat ? { [side]: 0, left: phone ? 8 : size, right: phone ? 8 : size, height: size } : { [side]: 0, top: size + 40, bottom: size + 40, width: size, flexDirection: "column" };
        return (
          <motion.div key={side} data-testid={`match-legs-${side}`} className="absolute flex items-center justify-around" style={box} initial={{ ...FROM[side], opacity: 0 }} animate={{ x: 0, y: 0, opacity: 1 }} transition={{ duration: 0.4, ease: "easeOut" }}>
            {Array.from({ length: n }).map((_, i) => (
              <span key={i} className="relative shrink-0" style={flat ? { width: wide, height: size } : { width: size, height: wide }}>
                <img src={`/art/paw-reach-0${((i * 3 + s * 2) % 8) + 1}.png`} alt="" draggable={false} className="absolute max-w-none" style={{ height: len, width: "auto", left: "50%", top: "50%", transform: `translate(-50%, -50%) rotate(${TURN[side] + tilt(i + s * 7)}deg) translateY(${len * 0.14}px)` }} />
              </span>
            ))}
          </motion.div>
        );
      })}
    </div>
  );
};

export const MatchScreen = ({ me, pet, onReport, onClose, onChat }) => {
  const ref = useRef(null);
  const [card, setCard] = useState(false);
  const phone = useWidth() < 768;
  const short = window.innerHeight < 800;
  const size = phone || short ? 72 : 92;
  const pad = size + (short && !phone ? 48 : 80); // legs stay ~80px away from the card (48px on short laptop screens so nothing scrolls)
  useDialogFocus(true, ref, onClose);
  return (
    <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="it's a match" tabIndex={-1} data-testid="match-screen-overlay" className="fixed inset-0 z-[100] overflow-hidden outline-none bg-[#FFFAF8]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <MatchLegs size={size} phone={phone} />
      <div data-testid="match-safe-zone" className="absolute z-[1] overflow-y-auto hide-scroll flex" style={{ top: pad, bottom: pad, left: phone ? 16 : pad, right: phone ? 16 : pad, containerType: "inline-size" }}>
        <button type="button" data-testid="match-close-btn" aria-label="close" onClick={onClose} className="btn btn-round !w-11 !h-11 !absolute right-0 top-0 z-[2]"><X size={18} /></button>
        <div data-testid="match-panel" className="m-auto w-full max-w-[760px] paper-panel px-4 py-5 md:px-8 md:py-7 flex flex-col items-center text-center">
          <div className="flex items-start justify-center gap-4 md:gap-8">
            <PetFrame testId="match-sticker-user" pet={me} size="lg" style={{ "--pf-w": "min(280px, 44cqw, 26vh)" }} />
            <PetFrame testId="match-sticker-partner" pet={pet} size="lg" style={{ "--pf-w": "min(280px, 44cqw, 26vh)" }} />
          </div>
          <h1 data-testid="match-screen-headline" className={`t-h1 mt-4 ${short ? "md:!text-[52px]" : "md:!text-[72px]"}`}>It's a <em>match</em>!</h1>
          <p className="caption mt-1">{me.name} × {pet.name}</p>
          <div data-testid="match-actions" className="match-grid">
            <button data-testid="btn-say-hi" onClick={onChat} className="btn"><Peek pet="indie" />say hi</button>
            <button data-testid="btn-make-our-card" onClick={() => setCard(true)} className="btn">make our card</button>
            <button data-testid="btn-view-compatibility" onClick={onReport} className="btn">see report</button>
            <button data-testid="btn-keep-sniffing" onClick={onClose} className="btn">keep swiping</button>
          </div>
        </div>
      </div>
      <ShareDialog card={card ? cardFor.match(me, pet) : null} open={card} onClose={() => setCard(false)} name="sniffr-match" />
    </motion.div>
  );
};
