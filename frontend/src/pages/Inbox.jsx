import { useEffect, useState } from "react";
import { PawSpinner, SleepingPet } from "../components/PetBits";
import { useNavigate, Link } from "react-router-dom";
import Frame, { Wordmark } from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { SignInGate } from "../components/SignInGate";
import { Paw } from "../components/Doodles";
import { api, isDemo, errMsg } from "../lib/api";
import { onRt } from "../lib/rt";
import { useSignedIn } from "../lib/session";

export const ago = (iso) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "now";
  if (s < 3600) return `${Math.floor(s / 60)}m`;
  if (s < 86400) return `${Math.floor(s / 3600)}h`;
  return `${Math.floor(s / 86400)}d`;
};

const Go = ({ id, onOpen, className, testId, children }) => onOpen
  ? <button data-testid={testId} onClick={() => onOpen(id)} className={`text-left ${className.includes("mx-4") ? "w-[calc(100%-2rem)]" : ""} ${className}`}>{children}</button>
  : <Link to={`/chat/${id}`} data-testid={testId} className={className}>{children}</Link>;

const NewRow = ({ items, onOpen }) => (
  <div data-testid="inbox-new-matches" className="mt-5">
    <div className="f-mono text-[11px] text-[var(--text-muted)] px-5">new matches</div>
    <div className="flex gap-4 overflow-x-auto hide-scroll px-5 pt-2 pb-3">
      {items.map((m, i) => (
        <Go key={m.id} id={m.id} onOpen={onOpen} testId={`new-match-${m.id}`} className="relative shrink-0 flex flex-col items-center gap-1 min-tap">
          <span className="rounded-full p-1" style={{ background: ["var(--peach)", "var(--butter)", "var(--mint)", "var(--sky)"][i % 4] }}><Sticker pet={m.pet} size={62} bounce={false} blob={false} /></span>
          <span className="absolute inset-[-4px] rounded-full border-[3px] border-[var(--accent)] ring-pulse" aria-label="not messaged yet" />
          <span className="text-xs font-bold max-w-[72px] truncate">{m.pet.name}</span>
        </Go>
      ))}
    </div>
  </div>
);

const Row = ({ m, onOpen, active }) => (
  <Go id={m.id} onOpen={onOpen} testId={`conversation-row-${m.id}`} className={`${active ? "bg-[var(--butter)]" : "bg-[var(--surface)]"} mx-4 mb-2.5 flex items-center gap-3 px-3.5 py-3 rounded-[24px] shadow-soft hover:-translate-y-0.5 transition-transform`}>
    <Sticker pet={m.pet} size={54} bounce={false} rotate={-3} />
    <div className="flex-1 min-w-0">
      <div className="flex items-center gap-2">
        <span className="font-extrabold text-[16px] truncate">{m.pet.name}</span>
        {m.overall != null && <span className="text-[11px] font-black bg-[var(--peach)] rounded-full px-2 py-0.5">{m.overall}%</span>}
        {m.demo && <span className="f-mono text-[9px] text-[var(--text-muted)]">demo pet</span>}
      </div>
      <p className={`text-[13.5px] truncate ${m.unread ? "font-extrabold" : "text-[var(--text-muted)] font-medium"}`}>{m.last_message}</p>
    </div>
    <div className="flex flex-col items-end gap-1.5">
      <span className="f-mono text-[10px] text-[var(--text-muted)]">{ago(m.last_at)}</span>
      {m.unread > 0 && <span data-testid={`unread-dot-${m.id}`} className="w-3 h-3 rounded-full bg-[var(--accent)]" aria-label={`${m.unread} unread`} />}
    </div>
  </Go>
);

export default function Inbox({ embedded, onOpen, activeId }) {
  const nav = useNavigate();
  const { loaded, signedIn } = useSignedIn();
  const [items, setItems] = useState(null);
  const [err, setErr] = useState(null);
  const allowed = signedIn || isDemo();

  useEffect(() => {
    if (!loaded || !allowed) return undefined;
    const load = () => api.get("/inbox").then((r) => setItems(r.data)).catch((e) => setErr(errMsg(e)));
    load();
    return onRt((e) => ["message", "match", "closed"].includes(e.type) && load());
  }, [loaded, allowed]);

  const Wrap = embedded ? "div" : Frame;
  if (loaded && !allowed) return <Wrap><SignInGate next="/inbox" /></Wrap>;
  const fresh = (items || []).filter((m) => m.new);
  const convos = (items || []).filter((m) => !m.new);
  return (
    <Wrap>
      <div data-testid={embedded ? "sidebar-inbox" : "inbox-page"} className="pb-6">
        <div className="flex items-center justify-between px-5 pr-[92px] lg:pr-5 pt-4 pb-3">
          {embedded ? <span className="f-display text-[22px]">matches</span> : <Wordmark className="text-[28px]" />}
          <span className="f-mono text-[11px] text-[var(--text-muted)]">{items ? `${items.length} ${items.length === 1 ? "match" : "matches"}` : ""}</span>
        </div>
        {!items && !err && <div className="h-60 flex items-center justify-center"><PawSpinner size={24} /></div>}
        {err && <p className="f-marker text-xl px-6 mt-10 text-center">{err}</p>}
        {items && items.length === 0 && (
          <div data-testid="inbox-empty" className="px-6 mt-14 text-center">
            <SleepingPet size={120} className="mx-auto mb-3" />
            <h2 className="f-display text-3xl">no matches <span className="f-serif text-[var(--coral-ink)]">yet</span></h2>
            <p className="f-marker text-xl mt-2">go sniff some profiles. they're waiting.</p>
            <button onClick={() => nav("/swipe")} className="btn btn-red mt-5">start swiping</button>
          </div>
        )}
        {fresh.length > 0 && <NewRow items={fresh} onOpen={onOpen} />}
        {convos.length > 0 && (
          <div className="mt-2">
            <div className="f-mono text-[11px] text-[var(--text-muted)] px-5 pb-1">conversations</div>
            {convos.map((m) => <Row key={m.id} m={m} onOpen={onOpen} active={m.id === activeId} />)}
          </div>
        )}
      </div>
    </Wrap>
  );
}
