import { motion } from "framer-motion";
import { MoreHorizontal } from "lucide-react";
import { Sticker } from "./Sticker";
import { Barcode } from "./Barcode";
import { tilt, hashNum } from "../lib/api";

const FIELDS = [["#1F3FD6", "#FFFDF6"], ["#D4321F", "#FFFDF6"], ["#D7F55B", "#1A1714"]];

const Front = ({ pet, onMore }) => {
  const [bg, fg] = FIELDS[hashNum(pet.id) % FIELDS.length];
  return (
    <div className="absolute inset-0 card-paper p-2.5 flex flex-col overflow-hidden" style={{ backfaceVisibility: "hidden" }}>
      <div data-testid="card-photo-area" className="relative flex-1 min-h-0 rounded-[14px] border-2 border-[var(--ink)] overflow-hidden flex items-center justify-center" style={{ background: bg }}>
        <div className="absolute top-2 left-3 right-3 flex gap-1" aria-hidden="true">
          {[0, 1, 2].map((i) => <span key={i} className="h-[3px] flex-1 rounded-full" style={{ background: fg, opacity: i === 0 ? 1 : 0.35 }} />)}
        </div>
        <span className="absolute top-5 left-3 f-mono text-[10px] font-medium px-2 py-0.5 rounded-full border-[1.5px]" style={{ color: fg, borderColor: fg }}>
          {pet.species}{pet.breed ? ` · ${pet.breed}` : ""}
        </span>
        <Sticker pet={pet} size={214} rotate={Number(tilt(pet.id, 4))} />
        <span className="absolute bottom-2 right-3 f-marker text-[15px] rotate-[-4deg]" style={{ color: fg }}>tap to flip</span>
      </div>
      <div className="px-1.5 pt-2.5">
        <div className="flex items-start justify-between gap-2">
          <h2 data-testid="card-pet-name" className="f-display text-[30px] leading-none">{pet.name}, <span className="f-serif">{pet.age}</span></h2>
          {onMore && (
            <button data-testid="card-more-button" aria-label={`more about ${pet.name}`} onPointerDownCapture={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); onMore(pet); }} className="min-tap -mt-2 -mr-1.5 rounded-full flex items-center justify-center hover:bg-[var(--paper)] transition-colors">
              <MoreHorizontal size={22} />
            </button>
          )}
        </div>
        <div data-testid="card-distance" className="f-mono text-[11px] text-[var(--muted)] mt-1">{pet.distance} · active now (probably napping)</div>
        <p data-testid="card-pet-bio" className="mt-1.5 text-[14.5px] leading-snug font-medium whitespace-pre-line">{pet.bio}</p>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div className="flex flex-wrap gap-1">{(pet.traits || []).slice(0, 3).map((t) => <span key={t} className="chip text-[10.5px]">{t}</span>)}</div>
          <Barcode id={pet.id} />
        </div>
      </div>
    </div>
  );
};

const Back = ({ pet }) => (
  <div className="absolute inset-0 card-paper notebook p-5 pl-11 flex flex-col overflow-hidden"
    style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
    <div className="f-mono text-[10px] text-[var(--muted)]">{pet.name}'s answers</div>
    <div className="flex-1 flex flex-col justify-center gap-5">
      {(pet.prompts || []).map((p) => (
        <div key={p.q}>
          <div className="f-mono text-[11px] font-medium">{p.q}</div>
          <div className="f-marker text-[24px] leading-[30px] text-[var(--cobalt)]">{p.a}</div>
        </div>
      ))}
    </div>
    <div className="self-start border-2 border-[var(--tomato)] text-[var(--tomato)] f-mono font-medium text-xs px-2 py-1 -rotate-3 rounded">
      looking for: {pet.looking_for}
    </div>
  </div>
);

export const PetCard = ({ pet, flipped, onMore }) => (
  <div className="absolute inset-0" style={{ perspective: 1200 }}>
    <motion.div className="absolute inset-0" style={{ transformStyle: "preserve-3d" }}
      animate={{ rotateY: flipped ? 180 : 0 }} transition={{ type: "spring", stiffness: 260, damping: 22 }}>
      <Front pet={pet} onMore={onMore} />
      <Back pet={pet} />
    </motion.div>
  </div>
);
