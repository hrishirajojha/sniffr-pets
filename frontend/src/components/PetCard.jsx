import { motion } from "framer-motion";
import { Sticker } from "./Sticker";
import { Barcode } from "./Barcode";
import { tilt } from "../lib/api";

const Front = ({ pet }) => (
  <div className="absolute inset-0 card-paper torn p-4 flex flex-col overflow-hidden" style={{ backfaceVisibility: "hidden" }}>
    <div className="flex items-center justify-between">
      <span className="f-mono text-[10px] text-[var(--muted)]">{pet.species}{pet.breed ? ` · ${pet.breed}` : ""}</span>
      <span data-testid="card-distance" className="f-mono text-[10px] font-bold text-white bg-[var(--cobalt)] rounded-full px-2 py-0.5 -rotate-2">{pet.distance}</span>
    </div>
    <div className="flex-1 min-h-0 flex items-center justify-center py-2">
      <Sticker pet={pet} size={210} rotate={Number(tilt(pet.id, 3))} />
    </div>
    <h2 data-testid="card-pet-name" className="f-display text-[34px] leading-none">
      {pet.name}, <span className="f-serif font-normal text-[var(--tomato)]">{pet.age}</span>
    </h2>
    <p data-testid="card-pet-bio" className="mt-2 text-[15px] leading-snug font-bold whitespace-pre-line">{pet.bio}</p>
    <div className="mt-2.5 flex flex-wrap gap-1.5">
      {(pet.traits || []).map((t) => <span key={t} className="chip">{t}</span>)}
    </div>
    <div className="mt-3 flex items-end justify-between">
      <Barcode id={pet.id} />
      <span className="f-marker text-[12px] text-[var(--muted)] rotate-[-4deg]">tap to flip ↻</span>
    </div>
  </div>
);

const Back = ({ pet }) => (
  <div className="absolute inset-0 card-paper notebook p-5 pl-11 flex flex-col overflow-hidden"
    style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
    <div className="f-mono text-[10px] text-[var(--muted)]">{pet.name}'s answers</div>
    <div className="flex-1 flex flex-col justify-center gap-5">
      {(pet.prompts || []).map((p) => (
        <div key={p.q}>
          <div className="f-mono text-[11px] font-bold">{p.q}</div>
          <div className="f-marker text-[19px] leading-[30px] text-[var(--cobalt)]">{p.a}</div>
        </div>
      ))}
    </div>
    <div className="self-start border-2 border-[var(--tomato)] text-[var(--tomato)] f-mono font-bold text-xs px-2 py-1 -rotate-3 rounded">
      looking for: {pet.looking_for}
    </div>
  </div>
);

export const PetCard = ({ pet, flipped }) => (
  <div className="absolute inset-0" style={{ perspective: 1200 }}>
    <motion.div className="absolute inset-0" style={{ transformStyle: "preserve-3d" }}
      animate={{ rotateY: flipped ? 180 : 0 }} transition={{ type: "spring", stiffness: 260, damping: 22 }}>
      <Front pet={pet} />
      <Back pet={pet} />
    </motion.div>
  </div>
);
