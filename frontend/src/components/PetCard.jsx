import { motion } from "framer-motion";
import { MoreHorizontal } from "lucide-react";
import { Sticker } from "./Sticker";
import { BoneTag, traitIcon } from "./PetBits";

import { tilt, hashNum } from "../lib/api";

const FIELDS = [["var(--peach)", "#3B2A25"], ["var(--mint)", "#3B2A25"], ["var(--sky)", "#3B2A25"], ["var(--butter)", "#3B2A25"]];

const Front = ({ pet, onMore }) => {
  const [bg] = FIELDS[hashNum(pet.id) % FIELDS.length];
  return (
    <div className="absolute inset-0 card-paper rounded-[32px] p-3 flex flex-col overflow-hidden" style={{ backfaceVisibility: "hidden" }}>
      <div data-testid="card-photo-area" className="relative basis-[58%] shrink-0 min-h-0 rounded-[26px] overflow-hidden flex items-center justify-center" style={{ background: "var(--bg)" }}>
        <div className="absolute w-[78%] aspect-square" style={{ background: bg, borderRadius: "46% 54% 52% 48% / 52% 44% 56% 48%" }} aria-hidden="true" />
        <div className="absolute top-2 left-3 right-3 flex gap-1" aria-hidden="true">
          {[0, 1, 2].map((i) => <span key={i} className="h-[3px] flex-1 rounded-full" style={{ background: "var(--text)", opacity: i === 0 ? 1 : 0.35 }} />)}
        </div>
        <span className="absolute top-5 left-3 text-[11px] font-extrabold px-2.5 py-1 rounded-full bg-[var(--surface)] shadow-soft text-[var(--text)]">
          {pet.species}{pet.breed ? ` · ${pet.breed}` : ""}
        </span>
        <span className="absolute top-5 right-3 z-[1] rotate-[8deg]"><BoneTag text={String(hashNum(pet.id) % 9000 + 1000)} /></span>
        <Sticker pet={pet} size={206} rotate={Number(tilt(pet.id, 4))} blob={false} />
        <span className="absolute bottom-2 right-3 f-marker text-[17px] rotate-[-4deg] text-[var(--text-muted)]">tap to flip</span>
      </div>
      <div className="px-1.5 pt-2.5">
        <div className="flex items-start justify-between gap-2">
          <h2 data-testid="card-pet-name" className="f-display f-hero text-[30px] leading-none">{pet.name}, <span className="font-medium text-[var(--text-muted)]">{pet.age}</span></h2>
          {onMore && (
            <button data-testid="card-more-button" aria-label={`more about ${pet.name}`} onPointerDownCapture={(e) => e.stopPropagation()}
              onClick={(e) => { e.stopPropagation(); onMore(pet); }} className="min-tap -mt-2 -mr-1.5 rounded-full flex items-center justify-center hover:bg-[var(--bg)] transition-colors">
              <MoreHorizontal size={22} />
            </button>
          )}
        </div>
        <div data-testid="card-distance" className="text-[12px] font-bold text-[var(--text-muted)] mt-1 flex items-center gap-1.5 flex-wrap">
          {pet.near && <span data-testid="card-distance-bucket" className="bg-[var(--mint)] rounded-full px-2 py-0.5 text-[11px] font-black text-[var(--text)]">{pet.near}</span>}
          <span>≈ {pet.distance}{pet.is_seed ? " · demo pet" : ""}</span>
        </div>
        <p data-testid="card-pet-bio" className="mt-1.5 text-[14.5px] leading-snug font-bold whitespace-pre-line">{pet.bio}</p>
        <div className="mt-2 flex items-end justify-between gap-2">
          <div className="flex flex-wrap gap-1">{(pet.traits || []).slice(0, 3).map((t) => <span key={t} className="chip text-[10.5px]">{traitIcon(t)}{t}</span>)}</div>

        </div>
      </div>
    </div>
  );
};

const Back = ({ pet }) => (
  <div className="absolute inset-0 card-paper rounded-[32px] p-6 flex flex-col overflow-hidden"
    style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
    <div className="f-mono text-[10px] text-[var(--text-muted)]">{pet.name}'s answers</div>
    <div className="flex-1 flex flex-col justify-center gap-5">
      {(pet.prompts || []).map((p) => (
        <div key={p.q}>
          <div className="inline-block text-[12px] font-extrabold bg-[var(--peach)] rounded-full px-3 py-1">{p.q}</div>
          <div className="f-marker text-[25px] leading-[30px] mt-1">{p.a}</div>
        </div>
      ))}
    </div>
    <div className="self-start bg-[var(--mint)] text-xs font-extrabold px-3 py-1.5 -rotate-3 rounded-full">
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
