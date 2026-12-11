import { useRef, useState } from "react";
import { X } from "lucide-react";
import { motion } from "framer-motion";
import { PetFrame } from "./PetFrame";
import { PawsReach } from "./Patterns";
import { ShareDialog, cardFor } from "./share/StoryCard";
import { useDialogFocus } from "./Modal";
import { useWidth } from "./Frame";

export const MatchScreen = ({ me, pet, onReport, onClose, onChat }) => {
  const ref = useRef(null);
  const [card, setCard] = useState(false);
  const phone = useWidth() < 768;
  const short = window.innerHeight < 800;
  const size = phone ? 72 : short ? 84 : 112;
  const pad = size + 36; // paws never come within 24px of the content
  useDialogFocus(true, ref, onClose);
  return (
    <motion.div ref={ref} role="dialog" aria-modal="true" aria-label="it's a match" tabIndex={-1} data-testid="match-screen-overlay" className="fixed inset-0 z-[100] overflow-hidden outline-none pat-beans" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} transition={{ duration: 0.2 }}>
      <PawsReach size={size} sides={phone ? ["top", "bottom"] : undefined} />
      <div data-testid="match-safe-zone" className="absolute z-[1] overflow-y-auto hide-scroll flex" style={{ top: pad, bottom: pad, left: phone ? 16 : pad, right: phone ? 16 : pad, containerType: "inline-size" }}>
        <button type="button" data-testid="match-close-btn" aria-label="close" onClick={onClose} className="btn btn-round !w-11 !h-11 !absolute right-0 top-0 z-[2]"><X size={18} /></button>
        <div data-testid="match-panel" className="m-auto w-full max-w-[760px] paper-panel px-4 py-5 md:px-8 md:py-7 flex flex-col items-center text-center">
          <div className="flex items-start justify-center gap-4 md:gap-8">
            <PetFrame testId="match-sticker-user" pet={me} size="lg" style={{ "--pf-w": "min(280px, 44cqw, 26vh)" }} />
            <PetFrame testId="match-sticker-partner" pet={pet} size="lg" style={{ "--pf-w": "min(280px, 44cqw, 26vh)" }} />
          </div>
          <h1 data-testid="match-screen-headline" className={`t-h1 mt-4 ${short ? "md:!text-[52px]" : "md:!text-[72px]"}`}>It's a <em>match</em>!</h1>
          <p className="caption mt-1">{me.name} × {pet.name}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-3">
            <button data-testid="btn-say-hi" onClick={onChat} className="btn btn-red">say hi</button>
            <button data-testid="btn-make-our-card" onClick={() => setCard(true)} className="btn">make our card</button>
          </div>
          <div data-testid="match-links" className="mt-1 flex gap-6">
            <button data-testid="btn-view-compatibility" onClick={onReport} className="btn-text">see report</button>
            <button data-testid="btn-keep-sniffing" onClick={onClose} className="btn-text">keep swiping</button>
          </div>
        </div>
      </div>
      <ShareDialog card={card ? cardFor.match(me, pet) : null} open={card} onClose={() => setCard(false)} name="sniffr-match" />
    </motion.div>
  );
};
