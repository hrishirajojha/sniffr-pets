import { useEffect, useRef, useState } from "react";
import { useNavigate, Link } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import Frame, { Wordmark } from "../components/Frame";
import { TopCard, UnderCard, SwipeButtons } from "../components/SwipeDeck";
import { MatchScreen } from "../components/MatchScreen";
import { Sticker } from "../components/Sticker";
import { maybeEmergentToast } from "../components/EmergentToast";
import { Paw } from "../components/Doodles";
import { SlidersHorizontal, MessageCircle } from "lucide-react";
import { Sheet } from "../components/Sheet";
import { useBadge } from "../lib/session";
import { http, deviceId, getActivePet, setActivePet, takeDeck, errMsg, getPack, setPack, packParam, isDemo, shareLink } from "../lib/api";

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
  <button data-testid={testId} aria-label={label} onClick={onClick} className="relative min-tap rounded-full border-2 border-[var(--ink)] bg-[var(--card)] flex items-center justify-center shadow-[2px_2px_0_#1A1714] hover:-rotate-6 transition-transform">{children}</button>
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
      {packs.filter((p) => p.key === pack).map((p) => <p key={p.key} data-testid="pack-note" className="f-marker text-xl text-[var(--tomato)] mt-3 -rotate-1">{p.note}. first dates go local too.</p>)}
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
  <Link to={`/pet/${me.id}`} data-testid="active-pet-badge-trigger" className="flex items-center gap-1.5 bg-white border-2 border-[var(--ink)] rounded-full pl-1 pr-3 py-0.5 shadow-[2px_2px_0_#1A1714]">
    <Sticker pet={me} size={30} bounce={false} /><span className="f-mono text-[10px]">as <b>{me.name}</b></span>
  </Link>
) : (
  <Link to="/create" data-testid="active-pet-badge-trigger" className="f-mono text-[10px] bg-[var(--lime)] border-2 border-[var(--ink)] rounded-full px-3 py-1.5 -rotate-2">swiping as a guest · add your pet →</Link>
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

  return (
    <Frame>
      <div data-testid="swipe-deck-container" className="h-full flex flex-col pb-2">
        <header className="flex items-center justify-between px-4 pt-3 pb-2.5 border-b-[1.5px] border-[var(--ink)]">
          <IconBtn label="deck filters and settings" testId="btn-open-filters" onClick={() => setFilters(true)}><SlidersHorizontal size={19} /></IconBtn>
          <Wordmark className="text-[30px]" />
          <IconBtn label={`chats${badge ? `, ${badge} new` : ""}`} testId="btn-open-inbox" onClick={() => nav("/inbox")}>
            <MessageCircle size={20} />
            {badge > 0 && <span data-testid="inbox-unread-badge" className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[var(--tomato)] text-[var(--card)] text-[11px] font-extrabold flex items-center justify-center border-2 border-[var(--ink)]">{badge > 9 ? "9+" : badge}</span>}
          </IconBtn>
        </header>
        <div className="flex items-center justify-between px-4 mt-2.5 gap-2">
          <SwipingAs me={me} />
          {pack && <button data-testid="active-pack-pill" onClick={() => setFilters(true)} className="pill py-1 text-xs pill-on">{pack} pack</button>}
          {isDemo() && <span data-testid="demo-mode-pill" className="f-mono text-[10px] bg-[var(--lime)] border-[1.5px] border-[var(--ink)] rounded-full px-2 py-0.5">demo mode</span>}
        </div>
        <div className="relative flex-1 min-h-[440px] mt-3 mb-3 mx-4">
          {deck === null && <div className="absolute inset-0 flex items-center justify-center"><Paw size={48} className="pawhop text-[var(--tomato)]" /></div>}
          {deck && deck.length === 0 && (
            <div data-testid="deck-empty" className="absolute inset-0 card-paper flex flex-col items-center justify-center text-center p-6">
              <div className="f-display text-3xl">you sniffed <span className="f-serif font-normal text-[var(--tomato)]">everyone</span></div>
              <p className="f-marker mt-3 text-lg">go touch some grass. come back later.</p>
              <button onClick={() => nav("/top")} className="btn btn-paper mt-5">see the top 10</button>
            </div>
          )}
          {deck && deck[1] && <UnderCard key={`u-${deck[1].id}`} pet={deck[1]} />}
          {deck && deck[0] && <TopCard key={deck[0].id} ref={top} pet={deck[0]} onDone={onDone} onMore={setMore} />}
        </div>
        <SwipeButtons disabled={!deck?.length} onAction={(a) => top.current?.fly(a)} />
      </div>
      <AnimatePresence>
        {match && <MatchScreen me={me || ME_FALLBACK} pet={match.pet} onClose={() => setMatch(null)} onReport={() => nav(`/match/${match.id}`)} onChat={() => nav(`/chat/${match.id}`)} />}
      </AnimatePresence>
      <FilterSheet open={filters} onClose={() => setFilters(false)} pack={pack} onPack={switchMode} />
      <MoreSheet pet={more} onClose={() => setMore(null)} />
    </Frame>
  );
}
