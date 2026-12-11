import { lazy, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { useNavigate, Link, useSearchParams } from "react-router-dom";
import { createPortal } from "react-dom";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import Frame, { Wordmark, useWidth } from "../components/Frame";
import { TopCard, UnderCard, SwipeButtons } from "../components/SwipeDeck";
import { MatchScreen } from "../components/MatchScreen";
import { Sticker } from "../components/Sticker";
import { ping } from "../lib/hooks";
import { maybeEmergentToast } from "../components/EmergentToast";
import { Paw } from "../components/Doodles";
import { SlidersHorizontal, MessageCircle, MapPin, Map as MapIcon, List, X } from "lucide-react";
import { LocationCard } from "../components/Location";
import { useDialogFocus } from "../components/Modal";
import { useArea, getFilters, setFilters as saveFilters, RADII, deckGeoParams } from "../lib/theme";
import { Sheet } from "../components/Sheet";
import { useBadge, useSignedIn } from "../lib/session";
import { NearYou } from "../components/NearYou";
import { SignInModal } from "../components/SignInGate";
import { PawSpinner, PawDivider, SleepingPet } from "../components/PetBits";
import { http, deviceId, getActivePet, setActivePet, takeDeck, errMsg, getPack, setPack, packParam, isDemo, shareLink, EMERGENT_URL, ev, LOOKING } from "../lib/api";
const MapView = lazy(() => import("../components/MapView").then((m) => ({ default: m.MapView })));
const Thread = lazy(() => import("./Thread"));
const Inbox = lazy(() => import("./Inbox"));

export const ME_FALLBACK = { id: null, name: "mystery guest", photo_url: null };

export const useSwipe = () => {
  const me = getActivePet();
  const [match, setMatch] = useState(null);
  const send = async (pet, action) => {
    try {
      const { data } = await http.post("/swipe", { device_id: deviceId(), swiper_pet_id: me?.id || null, target_pet_id: pet.id, action, demo: isDemo() });
      if (action !== "pass") ping("sniff");
      if (data.match) { setMatch({ id: data.match_id, pet }); maybeEmergentToast(data.match_count); }
      if (data.needs_profile) toast(`${pet.name} is a real pet. make your pet's profile so they can sniff you back.`);
      return data;
    } catch (e) { toast.error(errMsg(e)); return null; }
  };
  return { me, match, setMatch, send };
};

const S = ({ children }) => <Suspense fallback={<div className="h-full" />}>{children}</Suspense>;
const IconBtn = ({ label, testId, onClick, children }) => (
  <button data-testid={testId} aria-label={label} onClick={onClick} className="relative btn btn-round flex items-center justify-center shadow-soft hover:-rotate-6 transition-transform">{children}</button>
);

const Opt = ({ on, onClick, testId, children }) => <button data-testid={testId} onClick={onClick} className={`pill min-h-[44px] ${on ? "pill-on" : ""}`}>{children}</button>;
const FilterSheet = ({ open, onClose, pack, onPack, filters, onFilters }) => {
  const [packs, setPacks] = useState([]);
  useEffect(() => { if (open && !packs.length) http.get("/packs").then((r) => setPacks(r.data)).catch(() => {}); }, [open, packs.length]);
  return (
    <Sheet open={open} onClose={onClose} title="deck filters" testId="deck-filter-sheet">
      <div className="f-mono text-[11px] text-[var(--text-muted)]">how far</div>
      <div className="flex flex-wrap gap-2 mt-2 mb-4">{RADII.map(([v, l]) => <Opt key={v} testId={`filter-radius-${v}`} on={filters.radius === v} onClick={() => onFilters({ ...filters, radius: v })}>{l}</Opt>)}</div>
      <div className="f-mono text-[11px] text-[var(--text-muted)]">which pets</div>
      <div className="flex flex-wrap gap-2 mt-2 mb-4">{[["", "all pets"], ["dog", "dogs"], ["cat", "cats"]].map(([v, l]) => <Opt key={l} testId={`filter-species-${v || "all"}`} on={filters.species === v} onClick={() => onFilters({ ...filters, species: v })}>{l}</Opt>)}</div>
      <div className="f-mono text-[11px] text-[var(--text-muted)]">looking for</div>
      <div className="flex flex-wrap gap-2 mt-2 mb-4">{["", ...LOOKING].map((v) => <Opt key={v || "any"} testId={`filter-looking-${(v || "any").replace(/ /g, "-")}`} on={filters.looking === v} onClick={() => onFilters({ ...filters, looking: v })}>{v || "anything"}</Opt>)}</div>
      <div className="f-mono text-[11px] text-[var(--text-muted)]">who shows up in your deck</div>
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
          <p className="f-mono text-[11px] text-[var(--text-muted)] mt-1">owner: {pet.owner_name || "a very proud human"} · {pet.is_seed ? "demo pet" : "real pet"}</p>
        </div>
      )}
    </Sheet>
  );
};

const DogTail = ({ wag }) => (
  <svg data-testid="dog-tail" data-wag={wag ? "1" : "0"} viewBox="0 0 90 90" aria-hidden="true" className={`dog-tail absolute -right-12 bottom-24 w-[86px] z-0 ${wag ? "wag" : ""}`} style={{ transform: wag ? undefined : "rotate(-30deg)" }}>
    <path d="M8 82C30 70 40 50 46 30S66 4 82 8" stroke="#E2A66B" strokeWidth="15" fill="none" strokeLinecap="round" />
    <path d="M70 6c8-2 14 2 12 8" stroke="#FFF3E8" strokeWidth="9" fill="none" strokeLinecap="round" />
  </svg>
);

const HOW = [["make a profile", "upload a photo and pick a notepad frame."], ["swipe as your pet", "sniff, pass or send a super treat."], ["match & say hi", "chat with the other human and plan a playdate."]];
const HowSteps = () => (
  <div data-testid="sidebar-how-it-works" className="px-5">
    <h3 className="f-display text-[20px]">how sniffr works</h3>
    <ol className="mt-3 flex flex-col gap-3">
      {HOW.map(([t, d], i) => (
        <li key={t} className="flex gap-2.5">
          <span className="w-8 h-8 shrink-0 rounded-full bg-[var(--peach)] flex items-center justify-center" style={{ transform: `rotate(${i % 2 ? 14 : -10}deg)` }}><Paw size={16} /></span>
          <div><div className="text-[14px] font-black">{t}</div><div className="text-[12.5px] font-bold text-[var(--text-muted)] leading-snug">{d}</div></div>
        </li>
      ))}
    </ol>
  </div>
);

const MyPetCard = ({ me }) => me ? (
  <div data-testid="sidebar-my-pet" className="mx-4 rounded-[24px] bg-[var(--surface-2)] p-3 flex items-center gap-3">
    <Sticker pet={me} size={58} rotate={-5} bounce={false} />
    <div className="min-w-0">
      <div className="text-[11px] font-extrabold text-[var(--text-muted)]">swiping as</div>
      <div className="f-display text-[20px] truncate">{me.name}</div>
      <Link to={`/pet/${me.id}`} data-testid="sidebar-edit-profile" className="text-[12px] font-black text-[var(--coral-ink)] underline underline-offset-4">edit profile</Link>
    </div>
  </div>
) : (
  <div data-testid="sidebar-guest-card" className="mx-4 rounded-[24px] bg-[var(--butter)] p-4 -rotate-1">
    <div className="f-display text-[19px]">swiping as a guest</div>
    <Link to="/create" data-testid="sidebar-add-pet" className="inline-flex min-h-[44px] items-center text-[14px] font-black underline underline-offset-4">add your pet →</Link>
  </div>
);

const SideLink = ({ to, label, testId }) => (
  <Link to={to} data-testid={testId} className="min-h-[44px] px-3 rounded-full inline-flex items-center text-[14px] font-extrabold hover:bg-[var(--surface-2)] transition-colors">{label}</Link>
);

const SwipingAs = ({ me }) => me ? (
  <Link to={`/pet/${me.id}`} data-testid="active-pet-badge-trigger" className="flex items-center gap-1.5 bg-[var(--surface)] border-2 border-[var(--edge)] rounded-full pl-1 pr-3 py-0.5 shadow-soft">
    <Sticker pet={me} size={30} bounce={false} /><span className="f-mono text-[10px]">as <b>{me.name}</b></span>
  </Link>
) : (
  <Link to="/create" data-testid="active-pet-badge-trigger" className="f-mono text-[10px] bg-[var(--lime)] border-2 border-[var(--edge)] rounded-full px-3 py-1.5 -rotate-2">swiping as a guest · add your pet →</Link>
);

// long area names truncate inside a pill; tap shows the full name (wraps to two lines at most)
const AreaName = ({ area }) => {
  const [full, setFull] = useState(false);
  const box = useRef(null);
  useEffect(() => {
    if (!full) return undefined;
    const out = (e) => { if (!box.current?.contains(e.target)) setFull(false); };
    const esc = (e) => { if (e.key === "Escape") { e.stopPropagation(); setFull(false); } };
    document.addEventListener("pointerdown", out); window.addEventListener("keydown", esc, true);
    return () => { document.removeEventListener("pointerdown", out); window.removeEventListener("keydown", esc, true); };
  }, [full]);
  const name = area && !["your area", "near you", "unknown"].includes(area.area) ? area.area : "";
  return (
    <span ref={box} data-testid="near-you-area" className="min-w-0 flex items-center gap-1 text-[14px] font-black">
      <span className="shrink-0">near you</span>
      {name && <button type="button" data-testid="near-you-area-name" title={name} aria-label={`area: ${name}`} aria-expanded={full} onClick={(e) => { const el = e.currentTarget; const cut = el.scrollWidth > el.clientWidth; setFull((x) => !x && cut); }}
        className="min-w-0 max-w-[150px] sm:max-w-[220px] px-2.5 py-0.5 rounded-full bg-[var(--surface)] shadow-soft text-left leading-tight truncate">{name}</button>}
      {name && full && <span data-testid="near-you-area-full" role="status" className="absolute left-4 right-4 top-full mt-1 z-[20] px-3 py-2 rounded-[18px] bg-[var(--surface)] shadow-soft text-[13px] font-extrabold leading-snug line-clamp-2">{name}</span>}
    </span>
  );
};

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
  const { signedIn } = useSignedIn();
  const allowed = signedIn || isDemo();
  const [gate, setGate] = useState(false);
  const [wag, setWag] = useState(false);
  const params = () => ({ device_id: deviceId(), ...packParam(), ...deckGeoParams() });
  const area = useArea();
  const [askLoc, setAskLoc] = useState(!area && !sessionStorage.getItem("sniffr_loc_asked"));
  const [filt, setFilt] = useState(getFilters());
  const [q, setQ] = useSearchParams();
  const view = q.get("view") === "map" && area ? "map" : "deck";
  const setView = (v) => setQ(v === "map" ? { view: "map" } : {});
  const reload = async () => {
    setDeck(null);
    try { const { data } = await http.get("/deck", { params: params() }); setDeck(data.filter((p) => !seen.current.has(p.id))); } catch { setDeck([]); }
  };
  const onFilters = (f) => { saveFilters(f); setFilt(f); };
  useEffect(() => { setPackState(getPack()); if (deck !== null || area) reload(); }, [area?.lat, area?.lon, filt.radius, filt.species, filt.looking]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    http.get("/world/notifications", { params: { device_id: deviceId() } }).then((r) => r.data.forEach((n) => toast(`someone${n.from_country ? ` in ${n.from_country}` : " abroad"} sent ${n.pet_name} a paw`))).catch(() => {});
    takeDeck().then(setDeck);
    if (me?.id) http.get(`/pets/${me.id}`, { params: { device_id: deviceId() } })
      .then(({ data: p }) => setActivePet({ id: p.id, name: p.name, photo_url: p.photo_url, cutout: p.cutout, species: p.species, crop: p.crop, frame: p.frame })).catch(() => {});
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
  const closeChat = useCallback(() => (mode === "tab" ? setDrawer(false) : setChat(null)), [mode]);
  const drawerRef = useRef(null);
  // while the tablet drawer is open its own header carries the theme toggle
  useEffect(() => { document.body.toggleAttribute("data-drawer-open", drawer); return () => document.body.removeAttribute("data-drawer-open"); }, [drawer]);
  useDialogFocus(drawer, drawerRef, () => setDrawer(false));
  const openChat = (id) => { if (!allowed) return setGate(id); if (mode === "phone") return nav(`/chat/${id}`); setChat(id); if (mode === "tab") setDrawer(true); };
  const openInbox = () => (!allowed ? setGate(true) : mode === "phone" ? nav("/inbox") : mode === "tab" ? setDrawer(true) : null);
  useEffect(() => {
    if (mode === "phone") return undefined;
    const on = (e) => {
      if (["INPUT", "TEXTAREA"].includes(e.target.tagName) || e.target.isContentEditable) return;
      if (match && e.key === "Enter") { e.preventDefault(); const id = match.id; setMatch(null); openChat(id); return; }
      if (match || filters || more || gate || askLoc || drawer || view === "map") return;
      const k = { ArrowLeft: "pass", ArrowRight: "sniff", ArrowUp: "treat" }[e.key];
      if (k) { e.preventDefault(); top.current?.fly(k); }
      if (e.key === " ") { e.preventDefault(); top.current?.flip(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const deckUI = (
      <div data-testid="swipe-deck-container" className={`h-full flex flex-col pb-2 ${mode !== "phone" && !(view === "map" && w >= 1440) ? "w-full max-w-[440px] mx-auto" : "w-full"}`}>
        <header className={`flex items-center justify-between px-4 pt-3 pb-2.5 ${mode === "phone" ? "pr-[92px] border-b-[1.5px] border-[var(--edge)]" : ""}`}>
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
            {badge > 0 && <span data-testid="inbox-unread-badge" className="absolute -top-1.5 -right-1.5 min-w-[20px] h-5 px-1 rounded-full bg-[var(--accent)] text-[var(--text)] text-[11px] font-extrabold flex items-center justify-center">{badge > 9 ? "9+" : badge}</span>}
          </IconBtn>)}
        </header>
        <div data-testid="near-you-header" className="relative flex items-center justify-between px-4 mt-2.5 gap-2">
          <div className="min-w-0 flex items-center gap-1.5">
            <MapPin size={16} className="shrink-0 text-[var(--coral-ink)]" />
            <AreaName area={area} />
            <button data-testid="btn-change-location" onClick={() => setAskLoc(true)} className="min-h-[44px] px-1.5 text-[12px] font-extrabold text-[var(--coral-ink)] underline underline-offset-4 shrink-0">{area ? "change" : "set location"}</button>
          </div>
          <div data-testid="view-toggle" role="group" aria-label="list or map view" className="shrink-0 inline-flex p-1 rounded-full bg-[var(--surface)] shadow-soft">
            <button data-testid="btn-view-list" aria-pressed={view === "deck"} onClick={() => setView("deck")} aria-label="list view" className={`min-h-[38px] px-2.5 sm:px-3 rounded-full inline-flex items-center gap-1 text-[13px] font-extrabold transition-colors ${view === "deck" ? "bg-[var(--accent)] text-[var(--text-on-accent)]" : "text-[var(--text-muted)]"}`}><List size={15} /><span className="hidden sm:inline">list</span></button>
            <button data-testid="btn-view-map" aria-pressed={view === "map"} onClick={() => setView("map")} disabled={!area} title={area ? undefined : "set your location to see the map"} aria-label="map view" className={`min-h-[38px] px-2.5 sm:px-3 rounded-full inline-flex items-center gap-1 text-[13px] font-extrabold transition-colors disabled:opacity-40 ${view === "map" ? "bg-[var(--accent)] text-[var(--text-on-accent)]" : "text-[var(--text-muted)]"}`}><MapIcon size={15} /><span className="hidden sm:inline">map</span></button>
          </div>
        </div>
        <div data-testid="deck-filter-row" className="shrink-0 flex items-center gap-2 px-4 mt-1.5 overflow-x-auto hide-scroll">
          <button data-testid="filter-pill-radius" onClick={() => setFilters(true)} className="pill min-h-[40px] text-[12.5px] shrink-0 pill-on">{(RADII.find(([v]) => v === filt.radius) || RADII[4])[1]}</button>
          <button data-testid="filter-pill-species" onClick={() => setFilters(true)} className={`pill min-h-[40px] text-[12.5px] shrink-0 ${filt.species ? "pill-on" : ""}`}>{filt.species ? `${filt.species}s` : "all pets"}</button>
          <button data-testid="filter-pill-looking" onClick={() => setFilters(true)} className={`pill min-h-[40px] text-[12.5px] shrink-0 ${filt.looking ? "pill-on" : ""}`}>looking for: {filt.looking || "any"}</button>
        </div>
        <div className="flex items-center justify-between px-4 mt-2.5 gap-2">
          {mode !== "desk" ? <SwipingAs me={me} /> : <span />}
          {pack && mode !== "desk" && <button data-testid="active-pack-pill" onClick={() => setFilters(true)} className="pill py-1 text-xs pill-on">{pack} pack</button>}
          {isDemo() && <span data-testid="demo-mode-pill" className="f-mono text-[10px] bg-[var(--lime)] border-[1.5px] border-[var(--edge)] rounded-full px-2 py-0.5">demo mode</span>}
        </div>
        {view === "map" ? <div data-testid="map-view-area" className={`relative z-0 flex-1 min-h-[440px] mt-3 mb-3 ${w >= 1440 ? "mx-6" : "mx-4"}`}><S><MapView area={area} /></S></div> : <>
        <div className="relative flex-1 min-h-[440px] mt-3 mb-3 mx-4">
          {mode !== "phone" && <DogTail wag={wag} />}
          {deck === null && <div className="absolute inset-0 flex items-center justify-center"><PawSpinner size={30} label="loading the deck" /></div>}
          {deck && deck.length === 0 && (
            <div data-testid="deck-empty" className="absolute inset-0 card-paper flex flex-col items-center justify-center text-center p-6">
              <SleepingPet size={140} className="mb-4" />
              <div className="f-display text-3xl">you sniffed <span className="f-serif font-normal text-[var(--coral-ink)]">everyone</span></div>
              <p className="f-marker mt-3 text-lg">{area && filt.radius < 30 ? "nobody new this close. try a wider walk." : "go touch some grass. come back later."}</p>
              {area && filt.radius < 30 && <button data-testid="btn-widen-radius" onClick={() => onFilters({ ...filt, radius: 30 })} className="btn btn-red mt-4">show my whole city</button>}
              <button onClick={() => nav("/top")} className="btn btn-paper mt-5">see the top 10</button>
            </div>
          )}
          {deck && deck[1] && <UnderCard key={`u-${deck[1].id}`} pet={deck[1]} />}
          {deck && deck[0] && <TopCard key={deck[0].id} ref={top} pet={deck[0]} onDone={onDone} onMore={setMore} />}
        </div>
        <SwipeButtons disabled={!deck?.length} onAction={(a) => top.current?.fly(a)} onSniffHover={setWag} /></>}
        {mode !== "phone" && <p data-testid="keyboard-hint" className="text-center text-[12px] font-bold text-[var(--text-muted)] mt-3">← pass · → sniff · ↑ super treat · space flip · enter open chat</p>}
      </div>
  );
  const overlays = (
    <>
      {createPortal(<AnimatePresence>
        {match && <MatchScreen me={me || ME_FALLBACK} pet={match.pet} onClose={() => setMatch(null)} onReport={() => nav(`/match/${match.id}`)} onChat={() => { const id = match.id; setMatch(null); openChat(id); }} />}
      </AnimatePresence>, document.body)}
      <FilterSheet open={filters} onClose={() => setFilters(false)} pack={pack} onPack={switchMode} filters={filt} onFilters={onFilters} />
      <LocationCard open={askLoc} onDone={() => { sessionStorage.setItem("sniffr_loc_asked", "1"); setAskLoc(false); }} onClose={() => { sessionStorage.setItem("sniffr_loc_asked", "1"); setAskLoc(false); }} />
      <MoreSheet pet={more} onClose={() => setMore(null)} />
      <SignInModal open={!!gate} next={typeof gate === "string" ? `/chat/${gate}` : "/inbox"} onClose={() => setGate(false)} />
    </>
  );
  const chatPane = chat && allowed ? <Thread key={chat} embedId={chat} onClose={closeChat} /> : <NearYou />;
  if (mode === "phone") return <Frame app edge>{deckUI}{overlays}</Frame>;
  if (mode === "tab") return (
    <Frame app wide edge>
      <div className="h-full flex flex-col"><div className="flex-1 min-h-0">{deckUI}</div></div>
      {createPortal(<AnimatePresence>
        {drawer && (
          <motion.div className="fixed inset-0 z-[100]" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}>
            <button aria-label="close chats" tabIndex={-1} className="modal-backdrop absolute inset-0" onClick={() => setDrawer(false)} />
            <motion.aside ref={drawerRef} role="dialog" aria-modal="true" aria-label="chats" tabIndex={-1} data-testid="chat-drawer" className="absolute right-3 top-3 bottom-3 w-[420px] bg-[var(--bg)] rounded-[30px] shadow-soft overflow-hidden flex flex-col"
              initial={{ x: 460 }} animate={{ x: 0 }} exit={{ x: 460 }} transition={{ type: "spring", stiffness: 320, damping: 30 }}>
              <div data-testid="chat-drawer-header" className="flex items-center justify-between gap-2 px-4 pt-3 pb-1 shrink-0">
                <span className="f-display text-[22px]">chats</span>
                <div className="flex items-center gap-2"><button data-testid="chat-drawer-close" aria-label="close chats" onClick={() => setDrawer(false)} className="min-tap rounded-full flex items-center justify-center hover:bg-[var(--surface-2)]"><X size={20} /></button></div>
              </div>
              <S>{chat ? <div className="flex-1 min-h-0">{chatPane}</div> : <div className="flex-1 overflow-y-auto hide-scroll pt-2"><Inbox embedded onOpen={openChat} /></div>}</S>
              {chat && <button data-testid="drawer-back-to-list" onClick={() => setChat(null)} className="pill m-3">all chats</button>}
            </motion.aside>
          </motion.div>
        )}
      </AnimatePresence>, document.body)}
      {overlays}
    </Frame>
  );
  return (
    <Frame app wide edge>
      <div data-testid="desktop-three-pane" className="h-full grid grid-cols-[250px_minmax(0,1fr)_320px] xl:grid-cols-[300px_minmax(0,1fr)_400px] gap-3 xl:gap-4 p-3 xl:p-4">
        <aside data-testid="desktop-sidebar" className="card-paper flex flex-col overflow-hidden">
          <nav data-testid="sidebar-nav" className="px-3 pt-3 pb-3 flex flex-wrap gap-0.5">
            <SideLink to="/top" label="most sniffed this week →" testId="sidebar-nav-top" />
          </nav>
          <MyPetCard me={me} />
          <PawDivider className="my-3" />
          <div className="flex-1 overflow-y-auto hide-scroll">{allowed ? <S><Inbox embedded onOpen={openChat} activeId={chat} /></S> : <HowSteps />}</div>
          <a data-testid="sidebar-made-with-emergent" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="text-center text-[11px] font-extrabold text-[var(--text-muted)] py-3 hover:text-[var(--coral-ink)]">made with emergent ↗</a>
        </aside>
        <main className="min-h-0 overflow-y-auto hide-scroll">{deckUI}</main>
        <section data-testid="desktop-chat-pane" className="card-paper overflow-hidden min-h-0"><S>{chatPane}</S></section>
      </div>
      {overlays}
    </Frame>
  );
}
