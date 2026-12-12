import { motion } from "framer-motion";
import { MoreHorizontal } from "lucide-react";
import { PetFrame } from "./PetFrame";



const Front = ({ pet, onMore }) => (
  <div className="absolute inset-0 panel !bg-[var(--paper)] p-4 flex flex-col items-center overflow-hidden" style={{ backfaceVisibility: "hidden" }}>
    <div data-testid="card-photo-area" className="min-h-0 flex-1 w-full flex items-center justify-center" style={{ containerType: "size" }}>
      <PetFrame pet={pet} size="lg" style={{ "--pf-w": "min(420px, 76cqh, 94cqw)" }} />
    </div>
    <div className="w-full pt-3">
      <div className="flex items-start justify-between gap-2">
        <h2 data-testid="card-pet-name" className="f-display text-[40px] leading-none">{pet.name}</h2>
        {onMore && (
          <button data-testid="card-more-button" aria-label={`more about ${pet.name}`} onPointerDownCapture={(e) => e.stopPropagation()}
            onClick={(e) => { e.stopPropagation(); onMore(pet); }} className="min-tap -mt-1 -mr-1.5 flex items-center justify-center bg-transparent border-0 cursor-pointer"><MoreHorizontal size={22} /></button>
        )}
      </div>
      <p data-testid="card-distance" className="kicker mt-2">{[pet.near || pet.distance, pet.breed || pet.species, `${pet.age} yrs`].filter(Boolean).join(" · ")}</p>
      <ul className={`labels mt-3 flex gap-1.5 ${window.innerWidth >= 1024 && window.innerHeight < 880 ? "flex-nowrap overflow-hidden" : "flex-wrap"}`}>{(pet.traits || []).slice(0, 3).map((t) => <li key={t} className="tag">{t}</li>)}</ul>
    </div>
  </div>
);

const Back = ({ pet }) => (
  <div className="absolute inset-0 card-paper rounded-[32px] p-6 flex flex-col overflow-hidden"
    style={{ backfaceVisibility: "hidden", transform: "rotateY(180deg)" }}>
    <div className="f-mono text-[16px] text-[var(--text-muted)]">{pet.name}'s answers</div>
    <div className="flex-1 flex flex-col justify-center gap-5">
      {(pet.prompts || []).map((p) => (
        <div key={p.q}>
          <div className="inline-block text-[16px] font-extrabold bg-[var(--peach)] rounded-full px-3 py-1">{p.q}</div>
          <div className="f-marker text-[25px] leading-[30px] mt-1">{p.a}</div>
        </div>
      ))}
    </div>
    <div className="self-start bg-[var(--mint)] text-[16px] font-extrabold px-3 py-1.5 -rotate-3 rounded-full">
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
