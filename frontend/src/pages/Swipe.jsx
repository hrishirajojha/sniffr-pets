import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import Frame, { Wordmark, useWidth } from "../components/Frame";
import { TopCard, UnderCard, SwipeButtons } from "../components/SwipeDeck";
import { MatchScreen } from "../components/MatchScreen";
import { Sticker } from "../components/Sticker";
import { maybeEmergentToast } from "../components/EmergentToast";
import { Paw } from "../components/Doodles";
import { SlidersHorizontal, MessageCircle } from "lucide-react";
import { Sheet } from "../components/Sheet";
import { useBadge } from "../lib/session";
import { http, deviceId, getActivePet, setActivePet, takeDeck, errMsg, getPack, setPack, packParam, isDemo, shareLink, EMERGENT_URL, ev } from "../lib/api";
const Thread = lazy(() => import("./Thread"));
const Inbox = lazy(() => import("./Inbox"));

export const ME_FALLBACK = { id: null, name: "mystery guest", photo_url: null };

export const useSwipe = () => {
  const me = getActivePet();
  const [match, setMatch] = useState(null);
  const send = async (pet, action) => {
    try {
      const { data } = await http.post("/swipe", { device_id: deviceId(), swiper_pet_id: me?.id || null, target_pet_id: pet.id, action, demo: isDemo() });
      if (data.match) { setMatch({ id: data.match_id, pet }); maybeEmergentToast(data.match_count); }
      if (data.needs_profile) toast(`${pet.name} is a real pet. make your pet's profile so they can sniff you back.`);
      return data;
    } catch (e) { toast.error(errMsg(e)); return null; }
  };
  return { me, match, setMatch, send };
};

const IconBtn = ({ label, testId, onClick, children }) => (
  <button data-testid={testId} aria-label={label} onClick={onClick} className="relative min-tap rounded-full border-2 border-[var(--edge)] bg-[var(--card)] flex items-center justify-center shadow-soft hover:-rotate-6 transition-transform">{children}</button>
);

const FilterSheet = ({ open, onClose, pack, onPack }) => {
  const [packs, setPacks] = useState([]);
  useEffect(() => { if (open && !packs.length) http.get("/packs").then((r) => setPacks(r.data)).catch(() => {}); }, [open, packs.length]);
  return (
    <Sheet open={open} onClose={onClose} title="deck filters" testId="deck-filter-sheet">
      <div className="f-mono text-[11px] text-[var(--muted)]">who shows up in your deck</div>
      <div className="flex flex-wrap gap-2 mt-2">
        <button data-testid="deck-mode-everyone" onClick={() => onPack("")} className={`pill min-h-[44px] ${!pack ? "pill-on" : ""}`}>everyone</button>
        {packs.map((p) => <button key={p.key} data-testid={`deck-mode-${p.key}`} onClick={() => onPack(p.key)} className={`pill min-h-[44px] ${pack === p.key ? "pill-on" : ""}`}>{p.label}</button>)}
      </div>
      {packs.filter((p) => p.key === pack).map((p) => <p key={p.key} data-testid="pack-note" className="f-marker text-xl text-[var(--coral-ink)] mt-3 -rotate-1">{p.note}. first dates go local too.</p>)}
    </Sheet>
  );
};

const MoreSheet = ({ pet, onClose }) => {
  const nav = useNavigate();
  const copy = async () => { try { await navigator.clipboard.writeText(shareLink("pet", pet.id)); toast.success("link copied"); } catch { toast(shareLink("pet", pet.id)); } };
  return (
    <Sheet open={!!pet} onClose={onClose} title={pet ? `${pet.name}` : ""} testId="card-more-sheet">
      {pet && (
        <div className="flex flex-col gap-2">
          <button data-testid="more-view-profile" onClick={() => nav(`/pet/${pet.id}`)} className="btn btn-paper w-full">view full profile</button>
          <button data-testid="more-copy-link" onClick={copy} className="btn btn-paper w-full">copy {pet.name}'s link</button>
          <p className="f-mono text-[11px] text-[var(--muted)] mt-1">owner: {pet.owner_name || "a very proud human"} · {pet.is_seed ? "demo pet" : "real pet"}</p>
        </div>
      )}
    </Sheet>
  );
};

const SwipingAs = ({ me }) => me ? (
  <Link to={`/pet/${me.id}`} data-testid="active-pet-badge-trigger" className="flex items-center gap-1.5 bg-white border-2 border-[var(--edge)] rounded-full pl-1 pr-3 py-0.5 shadow-soft">
    <Sticker pet={me} size={30} bounce={false} /><span className="f-mono text-[10px]">as <b>{me.name}</b></span>
  </Link>
) : (
  <Link to="/create" data-testid="active-pet-badge-trigger" className="f-mono text-[10px] bg-[var(--lime)] border-2 border-[var(--edge)] rounded-full px-3 py-1.5 -rotate-2">swiping as a guest · add your pet →</Link>
);

export default function Swipe() {
  const nav = useNavigate();
  const [deck, setDeck] = useState(null);
  const top = useRef(null);
  const seen = useRef(new Set());
  const { me, match, setMatch, send } = useSwipe();

  const [pack, setPackState] = useState(getPack());
  const [filters, setFilters] = useState(false);
  const [more, setMore] = useState(null);
  const badge = useBadge();
  const params = () => ({ device_id: deviceId(), ...packParam() });

  useEffect(() => {
    takeDeck().then(setDeck);
    if (me?.id) http.get(`/pets/${me.id}`, { params: { device_id: deviceId() } })
      .then(({ data: p }) => setActivePet({ id: p.id, name: p.name, photo_url: p.photo_url, cutout: p.cutout })).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const switchMode = async (key) => {
    setFilters(false);
    if (key === pack) return;
    setPack(key); setPackState(key); setDeck(null);
    const { data } = await http.get("/deck", { params: params() });
    setDeck(data.filter((p) => !seen.current.has(p.id)));
  };

  const refill = async () => {
    const { data } = await http.get("/deck", { params: params() });
    setDeck((d) => [...d, ...data.filter((p) => !seen.current.has(p.id) && !d.some((x) => x.id === p.id))]);
  };

  const onDone = async (action) => {
    const pet = deck[0];
    seen.current.add(pet.id);
    setDeck((d) => d.slice(1));
    await send(pet, action);
    if (deck.length <= 4) refill().catch(() => {});
  };

  const w = useWidth();
  const mode = w >= 1024 ? "desk" : w >= 768 ? "tab" : "phone";
  const [chat, setChat] = useState(null);
  const [drawer, setDrawer] = useState(false);
  const openChat = (id) => { if (mode === "phone") return nav(`/chat/${id}`); setChat(id); if (mode === "tab") setDrawer(true); };
  const openInbox = () => (mode === "phone" ? nav("/inbox") : mode === "tab" ? setDrawer(true) : null);
  useEffect(() => {
    if (mode === "phone") return undefined;
    const on = (e) => {
      if (["INPUT", "TEXTAREA"].includes(e.target.tagName) || e.target.isContentEditable) return;
      if (match && e.key === "Enter") { e.preventDefault(); const id = match.id; setMatch(null); openChat(id); return; }
      if (match || filters || more) return;
      const k = { ArrowLeft: "pass", ArrowRight: "sniff", ArrowUp: "treat" }[e.key];
      if (k) { e.preventDefault(); top.current?.fly(k); }
      if (e.key === " ") { e.preventDefault(); top.current?.flip(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const deckUI = (
      <div data-testid="swipe-deck-container" className={`h-full flex flex-col pb-2 ${mode !== "phone" ? "w-full max-w-[440px] mx-auto" : ""}`}>
        <header className={`flex items-center justify-between px-4 pt-3 pb-2.5 ${mode === "phone" ? "border-b-[1.5px] border-[var(--edge)]" : ""}`}>
          <IconBtn label="deck filters and settings" testId="btn-open-filters" onClick={() => setFilters(true)}><SlidersHorizontal size={19} /></IconBtn>
          {mode === "desk" ? (
            <div className="flex gap-2">
              <button data-testid="deck-pill-all" onClick={() => switchMode("")} className={`pill min-h-[44px] ${!pack ? "pill-on" : ""}`}>all pets</button>
              <button data-testid="deck-pill-india" onClick={() => switchMode("india")} className={`pill min-h-[44px] ${pack === "india" ? "pill-on" : ""}`}>india pack</button>
            </div>
          ) : <Wordmark className="text-[30px]" />}
          {mode === "desk" ? <span className="w-11" /> : (
          <IconBtn label={`chats${badge ? `, ${badge} new` : ""}`} testId="btn-open-inbox" onClick={openInbox}>
            <MessageCircle size={20} />
            {badge > 0 && <span data-testid="inbox-unread-badge" className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[var(--tomato)] text-[var(--ink)] text-[11px] font-extrabold flex items-center justify-center">{badge > 9 ? "9+" : badge}</span>}
          </IconBtn>)}
        </header>
        <div className="flex items-center justify-between px-4 mt-2.5 gap-2">
          {mode !== "desk" ? <SwipingAs me={me} /> : <span />}
          {pack && <button data-testid="active-pack-pill" onClick={() => setFilters(true)} className="pill py-1 text-xs pill-on">{pack} pack</button>}
          {isDemo() && <span data-testid="demo-mode-pill" className="f-mono text-[10px] bg-[var(--lime)] border-[1.5px] border-[var(--edge)] rounded-full px-2 py-0.5">demo mode</span>}
        </div>
        <div className="relative flex-1 min-h-[440px] mt-3 mb-3 mx-4">
          {deck === null && <div className="absolute inset-0 flex items-center justify-center"><Paw size={48} className="pawhop text-[var(--coral-ink)]" /></div>}
          {deck && deck.length === 0 && (
            <div data-testid="deck-empty" className="absolute inset-0 card-paper flex flex-col items-center justify-center text-center p-6">
              <div className="f-display text-3xl">you sniffed <span className="f-serif font-normal text-[var(--coral-ink)]">everyone</span></div>
              <p className="f-marker mt-3 text-lg">go touch some grass. come back later.</p>
              <button onClick={() => nav("/top")} className="btn btn-paper mt-5">see the top 10</button>
            </div>
          )}
          {deck && deck[1] && <UnderCard key={`u-${deck[1].id}`} pet={deck[1]} />}
          {deck && deck[0] && <TopCard key={deck[0].id} ref={top} pet={deck[0]} onDone={onDone} onMore={setMore} />}
        </div>
        <SwipeButtons disabled={!deck?.length} onAction={(a) => top.current?.fly(a)} />
        {mode !== "phone" && <p data-testid="keyboard-hint" className="text-center text-[12px] font-bold text-[var(--muted)] mt-3">← pass · → sniff · ↑ super treat · space flip · enter open chat</p>}
      </div>
  );
  const overlays = (
    <>
      <AnimatePresence>
        {match && <MatchScreen me={me || ME_FALLBACK} pet={match.pet} onClose={() => setMatch(null)} onReport={() => nav(`/match/${match.id}`)} onChat={() => { const id = match.id; setMatch(null); openChat(id); }} />}
      </AnimatePresence>
      <FilterSheet open={filters} onClose={() => setFilters(false)} pack={pack} onPack={switchMode} />
      <MoreSheet pet={more} onClose={() => setMore(null)} />
    </>
  );
  const chatPane = chat ? <Thread key={chat} embedId={chat} onClose={() => (mode === "tab" ? setDrawer(false) : setChat(null))} /> : (
    <div data-testid="chat-empty-state" className="h-full flex flex-col items-center justify-center text-center px-8">
      <div className="w-36 h-36 rounded-full bg-[var(--sky)] flex items-center justify-center bob"><Paw size={64} className="text-[var(--ink)] opacity-70" /></div>
      <p className="f-display text-[24px] mt-5">no chat open.</p>
      <p className="f-marker text-[22px] text-[var(--muted)]">go sniff someone.</p>
    </div>
  );
  if (mode === "phone") return <Frame>{deckUI}{overlays}</Frame>;
  const S = ({ children }) => <Suspense fallback={<div className="h-full" />}>{children}</Suspense>;
  if (mode === "tab") return (
    <Frame wide nav={false}>
      <div className="h-full flex flex-col"><div className="px-6 pt-3"><Wordmark className="text-[32px]" /></div><div className="flex-1 min-h-0">{deckUI}</div></div>
      <AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-40" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button aria-label="close chats" className="absolute inset-0 bg-[var(--ink)]/30" onClick={() => setDrawer(false)} />
            <motion.aside data-testid="chat-drawer" className="absolute right-3 top-3 bottom-3 w-[420px] bg-[var(--paper)] rounded-[30px] shadow-soft overflow-hidden flex flex-col"
              initial={{ x: 460 }} animate={{ x: 0 }} exit={{ x: 460 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}>
              <S>{chat ? <div className="flex-1 min-h-0">{chatPane}</div> : <div className="flex-1 overflow-y-auto hide-scroll pt-2"><Inbox embedded onOpen={openChat} /></div>}</S>
              {chat && <button data-testid="drawer-back-to-list" onClick={() => setChat(null)} className="pill m-3">all chats</button>}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>
      {overlays}
    </Frame>
  );
  return (
    <Frame wide nav={false}>
      <div data-testid="desktop-three-pane" className="h-full grid grid-cols-[300px_minmax(0,1fr)_400px] gap-4 p-4">
        <aside data-testid="desktop-sidebar" className="card-paper flex flex-col overflow-hidden">
          <div className="px-5 pt-4 pb-2"><Wordmark className="text-[34px]" /></div>
          <div className="px-4"><SwipingAs me={me} /></div>
          <div className="flex-1 overflow-y-auto hide-scroll mt-2"><S><Inbox embedded onOpen={openChat} activeId={chat} /></S></div>
          <a data-testid="sidebar-made-with-emergent" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="text-center text-[11px] font-extrabold text-[var(--muted)] py-3 hover:text-[var(--coral-ink)]">made with emergent ↗</a>
        </aside>
        <main className="min-h-0 overflow-y-auto hide-scroll">{deckUI}</main>
        <section data-testid="desktop-chat-pane" className="card-paper overflow-hidden min-h-0"><S>{chatPane}</S></section>
      </div>
      {overlays}
    </Frame>
  );
}
