import { useEffect, useState } from "react";
import { PetFrame } from "../components/PetFrame";
import { EmptyState, Loading } from "../components/Kit";
import { useNavigate, Link } from "react-router-dom";
import Frame from "../components/Frame";
import { SignInGate } from "../components/SignInGate";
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
  ? <button type="button" data-testid={testId} onClick={() => onOpen(id)} className={`text-left w-full bg-transparent border-0 cursor-pointer ${className}`}>{children}</button>
  : <Link to={`/chat/${id}`} data-testid={testId} className={className}>{children}</Link>;

const NewRow = ({ items, onOpen }) => (
  <div data-testid="inbox-new-matches" className="mt-6">
    <p className="kicker px-5">New matches</p>
    <div className="flex gap-5 overflow-x-auto hide-scroll px-5 pt-3 pb-3">
      {items.map((m) => (
        <Go key={m.id} id={m.id} onOpen={onOpen} testId={`new-match-${m.id}`} className="shrink-0 !w-auto flex flex-col items-center gap-1.5 min-tap p-0">
          <PetFrame pet={m.pet} size="sm" style={{ "--pf-w": "72px" }} />
          <span className="f-display text-[18px] max-w-[84px] truncate">{m.pet.name}</span>
        </Go>
      ))}
    </div>
  </div>
);

const Row = ({ m, onOpen, active }) => (
  <Go id={m.id} onOpen={onOpen} testId={`conversation-row-${m.id}`} className={`flex items-center gap-4 px-5 py-3.5 border-t border-[var(--rule)] ${active ? "!bg-[var(--paper-2)]" : ""}`}>
    <PetFrame pet={m.pet} size="sm" style={{ "--pf-w": "60px" }} />
    <div className="flex-1 min-w-0">
      <div className="flex items-baseline gap-2">
        <span data-testid="inbox-pet-name" className="f-display text-[24px] leading-none truncate">{m.pet.name}</span>
        {m.overall != null && <span className="caption !text-[16px] shrink-0">{m.overall}% match</span>}
        {m.demo && <span className="text-[16px] text-[var(--ink-2)] shrink-0">demo pet</span>}
      </div>
      <p className={`text-[16px] truncate mt-1 ${m.unread ? "font-medium text-[var(--ink)]" : "text-[var(--ink-2)]"}`}>{m.last_message}</p>
    </div>
    <div className="flex flex-col items-end gap-2 shrink-0">
      <span className="caption !text-[16px]">{ago(m.last_at)}</span>
      {m.unread > 0 && <span data-testid={`unread-dot-${m.id}`} className="w-2.5 h-2.5 rounded-full bg-[var(--paw)]" aria-label={`${m.unread} unread`} />}
    </div>
  </Go>
);

export default function Inbox({ embedded, onOpen, activeId, Pane, chatId }) {
  const nav = useNavigate();
  const { loaded, signedIn } = useSignedIn();
  const [items, setItems] = useState(null);
  const [err, setErr] = useState(null);
  const [noPet, setNoPet] = useState(false);
  const allowed = signedIn || isDemo();

  useEffect(() => {
    if (!loaded || !allowed) return undefined;
    const load = () => api.get("/inbox").then((r) => setItems(r.data)).catch((e) => (e?.response?.status === 403 && /add your pet/.test(e.response.data?.detail || "") ? setNoPet(true) : setErr(errMsg(e))));
    load();
    return onRt((e) => ["message", "match", "closed"].includes(e.type) && load());
  }, [loaded, allowed]);

  const Wrap = embedded ? "div" : Frame;
  if (loaded && !allowed) return embedded ? <div><SignInGate next="/inbox" /></div> : <Frame wide edge plainFooter><SignInGate next="/inbox" bare /></Frame>;
  if (noPet) return (
    <Wrap {...(embedded ? {} : { bg: "garden", wide: true })}>
      <div data-testid="inbox-add-pet" className="wrap py-16 md:py-24">
        <div className="paper-panel max-w-[640px] mx-auto px-6 py-10 flex flex-col items-center text-center">
          <img src="/art/critter-golden-sitting.png" alt="" className="w-[150px] h-[150px] object-contain" />
          <h2 className="t-h2 !text-[36px] md:!text-[48px] mt-4">Add your pet to start <em>matching</em></h2>
          <p className="t-body mt-4">Your sniffs are saved. The moment your pet's profile is done, mutual sniffs turn into matches.</p>
          <button type="button" data-testid="inbox-make-profile" onClick={() => nav("/my-pet")} className="btn btn-red mt-6">make my pet's profile</button>
        </div>
      </div>
    </Wrap>
  );
  const pane = !!Pane;
  const emb = embedded || pane;
  const open = pane ? (m) => nav(`/chat/${m}`) : onOpen;
  const fresh = (items || []).filter((m) => m.new);
  const convos = (items || []).filter((m) => !m.new);
  const list = (
    <div data-testid={emb ? "sidebar-inbox" : "inbox-page"} className={emb ? "pb-10" : "paper-panel pb-10 mt-6 md:mt-10 mx-3"}>
      <div className="px-5 pt-6 pb-2">
        <p className="kicker">{items ? `${items.length} ${items.length === 1 ? "match" : "matches"}` : "Matches"}</p>
        <h1 className="t-h2 !text-[36px] md:!text-[56px] mt-2">Your <em>matches</em></h1>
      </div>
      {!items && !err && <div className="h-60 flex items-center justify-center"><Loading /></div>}
      {err && <p className="t-body px-5 mt-10">{err}</p>}
      {items && items.length === 0 && <EmptyState testId="inbox-empty" line="No matches yet. Go sniff some profiles." action="start swiping" onAction={() => nav("/swipe?view=cards")} />}
      {fresh.length > 0 && <NewRow items={fresh} onOpen={open} />}
      {convos.length > 0 && (
        <div data-testid="inbox-conversations" className="mt-4 border-b border-[var(--rule)]">
          <p className="kicker px-5 pb-3">Conversations</p>
          {convos.map((m) => <Row key={m.id} m={m} onOpen={open} active={m.id === (pane ? chatId : activeId)} />)}
        </div>
      )}
      {items && items.length > 0 && items.length < 4 && (
        <div data-testid="inbox-small-pack" className={`panel mx-5 mt-10 px-6 py-8 flex flex-col ${pane ? "" : "sm:flex-row sm:text-left"} items-center gap-6 text-center`}>
          <img src="/art/critter-golden-sitting.png" alt="" className="w-[110px] h-[110px] object-contain shrink-0" />
          <div>
            <p className="f-display text-[24px] leading-[1.15]">Your pack is small (for now). More sniffs, more friends.</p>
            <button type="button" data-testid="inbox-keep-sniffing" onClick={() => nav("/swipe?view=cards")} className="btn btn-red mt-5">keep sniffing</button>
          </div>
        </div>
      )}
    </div>
  );
  if (pane) return (
    <Frame app wide>
      <div data-testid="messenger" className="h-full px-8 py-4 grid grid-cols-[320px_minmax(0,1fr)] gap-4">
        <aside data-testid="messenger-list" className="paper-panel min-h-0 overflow-hidden"><div className="scroll-panel h-full">{list}</div></aside>
        <section data-testid="messenger-chat" className="paper-panel min-h-0 overflow-hidden flex flex-col">
          {chatId ? <div className="flex-1 min-h-0"><Pane key={chatId} embedId={chatId} onClose={() => nav("/inbox")} /></div>
            : <div className="m-auto"><EmptyState testId="messenger-empty" line="Pick a match to say hi." /></div>}
        </section>
      </div>
    </Frame>
  );
  return <Wrap>{list}</Wrap>;
}
