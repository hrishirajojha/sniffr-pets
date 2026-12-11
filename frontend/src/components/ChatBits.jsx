import { MapPin } from "lucide-react";
import { useRef, useState } from "react";
import { PLAYDATE_TIP, mapsLink } from "./Playdate";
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

const Stamp = () => (
  <div data-testid="playdate-confirmed-stamp" className="absolute right-3 top-3 w-[84px] h-[84px] rounded-full bg-[var(--paper)] border border-[var(--rule)] flex flex-col items-center justify-center" style={{ transform: "rotate(-10deg)" }}>
    <img src="/art/prop-paw-stamp.png" alt="" className="w-9 h-9 object-contain" /><span className="kicker !text-[16px] !text-[#6B3A1F]">confirmed</span>
  </div>
);

const Invite = ({ msg, onAnswer, onShare, busy, title, where, children, mine }) => (
  <div data-testid={`playdate-card-${msg.id}`} className="relative mx-auto w-[92%] max-w-[420px] panel !bg-[var(--paper)] p-5">
    {msg.status === "accepted" && <Stamp />}
    <p className="kicker">{title}</p>
    <p data-testid="playdate-card-park" className="f-display text-[28px] leading-[1.05] mt-2 pr-24">{where}</p>
    {children}
    <p data-testid="date-safety-tip" className="caption !text-[16px] mt-3">{PLAYDATE_TIP}</p>
    {msg.status === "proposed" && mine ? <p data-testid="playdate-waiting" className="text-[16px] mt-3">Sent. Waiting for their answer.</p> : msg.status === "proposed" ? (
      <div className="flex flex-wrap gap-2 mt-4">
        <button type="button" data-testid="btn-date-yes" disabled={busy} onClick={() => onAnswer(msg, "yes")} className="btn btn-red">we're in</button>
        <button type="button" data-testid="btn-date-another" disabled={busy} onClick={() => onAnswer(msg, "another")} className="btn">another day</button>
      </div>
    ) : <p className="text-[16px] mt-3">{msg.status === "accepted" ? "It's a playdate." : "Swapped for another plan."}</p>}
    {onShare && msg.status !== "declined" && <button type="button" data-testid="btn-playdate-card" onClick={() => onShare(msg)} className="btn-text mt-2">{msg.status === "accepted" ? "make our playdate card" : "make the invite card"}</button>}
  </div>
);

export const DateCard = ({ msg, onAnswer, onShare, busy, mine }) => msg.place ? (
  <Invite mine={mine} msg={msg} onAnswer={onAnswer} onShare={onShare} busy={busy} title="Playdate invite" where={msg.place.name}>
    <div className="flex flex-wrap gap-1.5 mt-3"><span className="tag">{msg.day}</span><span className="tag">{msg.time}</span>{msg.place.me && <span className="tag">you: {msg.place.me}</span>}</div>
    {msg.place.lat != null && <a href={mapsLink(msg.place)} target="_blank" rel="noopener noreferrer" data-testid="playdate-card-maps" className="btn-text mt-1"><MapPin size={14} />open in maps</a>}
  </Invite>
) : <Invite mine={mine} msg={msg} onAnswer={onAnswer} busy={busy} title="Suggested first date" where={msg.text} />;

export const Bubble = ({ msg, mine, isLastMine, onReact }) => {
  const [bar, setBar] = useState(false);
  const t = useRef(null);
  const start = () => { t.current = setTimeout(() => setBar(true), 420); };
  const stop = () => clearTimeout(t.current);
  if (msg.kind === "system") return <p data-testid={`chat-system-${msg.id}`} className="caption text-center">{msg.text}</p>;
  const reacts = Object.values(msg.reactions || {});
  const tone = msg.as_pet ? "bg-[var(--butter)] text-[var(--text)]" : mine ? "bg-[var(--paw)] !text-[var(--paper)]" : "bg-[var(--paper-2)] border border-[var(--rule)]";
  return (
    <div data-testid={`chat-message-${msg.id}`} className={`relative flex flex-col ${mine ? "items-end" : "items-start"}`}>
      {bar && <ReactBar onPick={(k) => { setBar(false); onReact(msg, k); }} />}
      {msg.as_pet && <span className="text-[10.5px] font-black mb-0.5 px-1 inline-flex items-center gap-1"><span className="w-4 h-4 rounded-full bg-[var(--butter)] inline-flex items-center justify-center"><Paw size={10} /></span>sent as {msg.pet_name?.toLowerCase()}</span>}
      <div onPointerDown={start} onPointerUp={stop} onPointerLeave={stop} onContextMenu={(e) => { e.preventDefault(); setBar(true); }}
        onDoubleClick={() => setBar(true)} className={`max-w-[78%] select-none text-[14.5px] leading-snug px-4 py-2.5 ${tone} ${mine ? "rounded-[16px_16px_4px_16px]" : "rounded-[16px_16px_16px_4px]"}`}>
        {msg.kind === "photo" ? <img src={imgSrc(msg.photo_url)} alt="pet" className="w-48 rounded-xl border-4 border-white" loading="lazy" /> : msg.text}
      </div>
      {bar && <button className="fixed inset-0 z-0 cursor-default" aria-label="close reactions" onClick={() => setBar(false)} />}
      <div className="flex items-center gap-1.5 mt-0.5 px-1">
        {reacts.map((k, i) => { const Icon = REACTS[k]; return Icon ? <Icon key={i} size={15} filled className="text-[var(--coral-ink)]" /> : null; })}
        <span className="text-[16px] font-bold text-[var(--text-muted)]">{time(msg.created_at)}{isLastMine ? ` · ${msg.seen_at ? "seen" : "sent"}` : ""}</span>
      </div>
    </div>
  );
};
