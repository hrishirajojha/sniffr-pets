import { useRef, useState } from "react";
import { PLAYDATE_TIP, mapsLink, SpotIcon } from "./Playdate";
import { motion } from "framer-motion";
import { Paw, Bone, Heart } from "./Doodles";
import { imgSrc } from "../lib/api";

export const REACTS = { paw: Paw, bone: Bone, heart: Heart };
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const ReactBar = ({ onPick }) => (
  <div data-testid="reaction-bar" className="absolute -top-12 z-10 flex gap-1 bg-[var(--surface)] rounded-full px-1.5 py-0.5 shadow-soft rise">
    {Object.entries(REACTS).map(([k, Icon]) => (
      <button key={k} data-testid={`react-${k}`} aria-label={`react with ${k}`} onClick={() => onPick(k)} className="min-tap rounded-full flex items-center justify-center hover:bg-[var(--peach)] text-[var(--coral-ink)]"><Icon size={20} filled /></button>
    ))}
  </div>
);

const PlaydateCard = ({ msg, onAnswer, busy }) => (
  <motion.div data-testid={`playdate-card-${msg.id}`} className="mx-auto w-[88%] rounded-[28px] bg-[var(--mint)] p-4 -rotate-1" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 320, damping: 16 }}>
    <div className="text-[11px] font-black opacity-75">playdate</div>
    <div className="flex items-center gap-2 mt-1"><SpotIcon kind={msg.place.kind} /><p className="font-black text-[16px] leading-snug">{msg.place.name}</p></div>
    <div className="flex flex-wrap gap-1.5 mt-2">
      <span className="chip !bg-[var(--surface)] !text-[var(--text)]">{msg.day}</span><span className="chip !bg-[var(--surface)] !text-[var(--text)]">{msg.time}</span>
      <span className="chip !bg-[var(--surface)] !text-[var(--text)]">you: {msg.place.me}</span>
    </div>
    <a href={mapsLink(msg.place)} target="_blank" rel="noopener noreferrer" data-testid="playdate-card-maps" className="inline-flex min-h-[40px] items-center text-[12px] font-black underline mt-1">open in maps</a>
    <p data-testid="date-safety-tip" className="f-marker text-[17px] leading-tight">{PLAYDATE_TIP}</p>
    {msg.status === "proposed" ? (
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button data-testid="btn-date-yes" disabled={busy} onClick={() => onAnswer(msg, "yes")} className="btn btn-paper text-sm py-2">i'm in</button>
        <button data-testid="btn-date-another" disabled={busy} onClick={() => onAnswer(msg, "another")} className="btn btn-lime text-sm py-2">suggest another</button>
      </div>
    ) : <div className="text-[12px] mt-3 font-black">{msg.status === "accepted" ? "it's a playdate." : "swapped for another spot"}</div>}
  </motion.div>
);

export const DateCard = ({ msg, onAnswer, busy }) => msg.place ? <PlaydateCard msg={msg} onAnswer={onAnswer} busy={busy} /> : (
  <motion.div data-testid={`date-card-${msg.id}`} className="mx-auto w-[88%] rounded-[28px] bg-[var(--mint)] p-4 -rotate-1" initial={{ scale: 0.8, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} transition={{ type: "spring", stiffness: 320, damping: 16 }}>
    <div className="text-[11px] font-black text-[var(--text-muted)]">suggested first date</div>
    <p className="font-extrabold text-[15px] leading-snug mt-1">{msg.text}</p>
    <p data-testid="date-safety-tip" className="f-marker text-[18px] mt-2">tip: {PLAYDATE_TIP}</p>
    {msg.status === "proposed" ? (
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button data-testid="btn-date-yes" disabled={busy} onClick={() => onAnswer(msg, "yes")} className="btn btn-paper text-sm py-2">sounds good</button>
        <button data-testid="btn-date-another" disabled={busy} onClick={() => onAnswer(msg, "another")} className="btn btn-lime text-sm py-2">suggest another</button>
      </div>
    ) : <div className="text-[12px] mt-3 font-black">{msg.status === "accepted" ? "it's a date." : "swapped for a new idea"}</div>}
  </motion.div>
);

export const Bubble = ({ msg, mine, isLastMine, onReact }) => {
  const [bar, setBar] = useState(false);
  const t = useRef(null);
  const start = () => { t.current = setTimeout(() => setBar(true), 420); };
  const stop = () => clearTimeout(t.current);
  if (msg.kind === "system") return <p data-testid={`chat-system-${msg.id}`} className="text-center f-marker text-lg text-[var(--text-muted)]">{msg.text}</p>;
  const reacts = Object.values(msg.reactions || {});
  const tone = msg.as_pet ? "bg-[var(--butter)] text-[var(--text)]" : mine ? "bg-[var(--paw)] !text-[var(--paper)]" : "bg-[var(--paper-2)] border border-[var(--rule)]";
  return (
    <motion.div data-testid={`chat-message-${msg.id}`} className={`relative flex flex-col ${mine ? "items-end" : "items-start"}`}
      initial={{ opacity: 0, scale: 0.8, y: 10 }} animate={{ opacity: 1, scale: 1, y: 0 }} transition={{ type: "spring", stiffness: 320, damping: 18 }} style={{ transformOrigin: mine ? "100% 100%" : "0% 100%" }}>
      {bar && <ReactBar onPick={(k) => { setBar(false); onReact(msg, k); }} />}
      {msg.as_pet && <span className="text-[10.5px] font-black mb-0.5 px-1 inline-flex items-center gap-1"><span className="w-4 h-4 rounded-full bg-[var(--butter)] inline-flex items-center justify-center"><Paw size={10} /></span>sent as {msg.pet_name?.toLowerCase()}</span>}
      <div onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onContextMenu={(e) => { e.preventDefault(); setBar(true); }}
        onDoubleClick={() => setBar(true)} className={`max-w-[78%] select-none text-[14.5px] font-bold leading-snug px-4 py-2.5 ${tone} ${mine ? "rounded-[22px_22px_6px_22px]" : "rounded-[22px_22px_22px_6px]"}`}>
        {msg.kind === "photo" ? <img src={imgSrc(msg.photo_url)} alt="pet" className="w-48 rounded-xl border-4 border-white" loading="lazy" /> : msg.text}
      </div>
      {bar && <button className="fixed inset-0 z-0 cursor-default" aria-label="close reactions" onClick={() => setBar(false)} />}
      <div className="flex items-center gap-1.5 mt-0.5 px-1">
        {reacts.map((k, i) => { const Icon = REACTS[k]; return Icon ? <Icon key={i} size={15} filled className="text-[var(--coral-ink)]" /> : null; })}
        <span className="text-[10px] font-bold text-[var(--text-muted)]">{time(msg.created_at)}{isLastMine ? ` · ${msg.seen_at ? "seen" : "sent"}` : ""}</span>
      </div>
    </motion.div>
  );
};
