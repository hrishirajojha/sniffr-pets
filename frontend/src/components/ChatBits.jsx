import { useRef, useState } from "react";
import { Paw, Bone, Heart } from "./Doodles";
import { imgSrc } from "../lib/api";

export const REACTS = { paw: Paw, bone: Bone, heart: Heart };
const time = (iso) => new Date(iso).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" });

const ReactBar = ({ onPick }) => (
  <div data-testid="reaction-bar" className="absolute -top-12 z-10 flex gap-1 bg-[var(--card)] border-2 border-[var(--ink)] rounded-full px-1.5 py-0.5 shadow-[2px_2px_0_#1A1714] rise">
    {Object.entries(REACTS).map(([k, Icon]) => (
      <button key={k} data-testid={`react-${k}`} aria-label={`react with ${k}`} onClick={() => onPick(k)} className="min-tap rounded-full flex items-center justify-center hover:bg-[var(--lime)] text-[var(--tomato)]"><Icon size={20} filled /></button>
    ))}
  </div>
);

export const DateCard = ({ msg, onAnswer, busy }) => (
  <div data-testid={`date-card-${msg.id}`} className="mx-auto w-[88%] card-paper torn p-4 -rotate-1">
    <div className="f-mono text-[10px] text-[var(--muted)]">suggested first date</div>
    <p className="font-extrabold text-[15px] leading-snug mt-1">{msg.text}</p>
    <p data-testid="date-safety-tip" className="f-marker text-[17px] text-[var(--cobalt)] mt-2">tip: meet in a public park, bring your own leash.</p>
    {msg.status === "proposed" ? (
      <div className="grid grid-cols-2 gap-2 mt-3">
        <button data-testid="btn-date-yes" disabled={busy} onClick={() => onAnswer(msg, "yes")} className="btn btn-lime text-sm py-2">sounds good</button>
        <button data-testid="btn-date-another" disabled={busy} onClick={() => onAnswer(msg, "another")} className="btn btn-paper text-sm py-2">suggest another</button>
      </div>
    ) : <div className="f-mono text-[11px] mt-3 font-medium">{msg.status === "accepted" ? "it's a date." : "swapped for a new idea"}</div>}
  </div>
);

export const Bubble = ({ msg, mine, isLastMine, onReact }) => {
  const [bar, setBar] = useState(false);
  const t = useRef(null);
  const start = () => { t.current = setTimeout(() => setBar(true), 420); };
  const stop = () => clearTimeout(t.current);
  if (msg.kind === "system") return <p data-testid={`chat-system-${msg.id}`} className="text-center f-marker text-lg text-[var(--muted)]">{msg.text}</p>;
  const reacts = Object.values(msg.reactions || {});
  const tone = msg.as_pet ? "bg-[var(--lime)] text-[var(--ink)] border-2 border-[var(--ink)]"
    : mine ? "bg-[var(--ink)] text-[var(--paper)] border-2 border-[var(--ink)]" : "bg-[var(--card)] border-2 border-[var(--ink)]";
  return (
    <div data-testid={`chat-message-${msg.id}`} className={`relative flex flex-col ${mine ? "items-end" : "items-start"}`}>
      {bar && <ReactBar onPick={(k) => { setBar(false); onReact(msg, k); }} />}
      {msg.as_pet && <span className="f-mono text-[10px] mb-0.5 px-1">sent as {msg.pet_name?.toLowerCase()}</span>}
      <div onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onContextMenu={(e) => { e.preventDefault(); setBar(true); }}
        onDoubleClick={() => setBar(true)} className={`max-w-[78%] select-none f-mono text-[13.5px] leading-relaxed px-3.5 py-2 ${tone} ${mine ? "rounded-[18px_18px_4px_18px]" : "rounded-[18px_18px_18px_4px]"}`}>
        {msg.kind === "photo" ? <img src={imgSrc(msg.photo_url)} alt="pet" className="w-48 rounded-xl border-4 border-white" loading="lazy" /> : msg.text}
      </div>
      {bar && <button className="fixed inset-0 z-0 cursor-default" aria-label="close reactions" onClick={() => setBar(false)} />}
      <div className="flex items-center gap-1.5 mt-0.5 px-1">
        {reacts.map((k, i) => { const Icon = REACTS[k]; return Icon ? <Icon key={i} size={15} filled className="text-[var(--tomato)]" /> : null; })}
        <span className="f-mono text-[9.5px] text-[var(--muted)]">{time(msg.created_at)}{isLastMine ? ` · ${msg.seen_at ? "seen" : "sent"}` : ""}</span>
      </div>
    </div>
  );
};
