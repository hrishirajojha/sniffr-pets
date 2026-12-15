import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { createPortal } from "react-dom";
import { AnimatePresence } from "framer-motion";
import { toast } from "@/lib/toast";
import { Ledge } from "../components/Backs";
import Frame, { useWidth } from "../components/Frame";
import { TopCard, UnderCard, SwipeButtons } from "../components/SwipeDeck";
import { MatchScreen } from "../components/MatchScreen";
import { ping, badgeNote } from "../lib/hooks";
import { maybeEmergentToast } from "../components/EmergentToast";
import { LocationCard } from "../components/Location";
import { useArea, getFilters, setFilters as saveFilters, deckGeoParams } from "../lib/theme";
import { Sheet } from "../components/Sheet";
import { useSignedIn } from "../lib/session";
import { MostSniffed, ParksCol } from "../components/NearYou";
import { useNearby } from "../lib/places";
import { SignInModal } from "../components/SignInGate";
import { SlidersHorizontal } from "lucide-react";
import { EmptyState, Loading, Tag, Peek } from "../components/Kit";
import { http, deviceId, getActivePet, setActivePet, takeDeck, errMsg, getPack, setPack, packParam, isDemo, shareLink, LOOKING } from "../lib/api";
import { loadMap } from "../lib/places";
const SnapMap = lazy(() => loadMap().then((m) => ({ default: m.SnapMap })));


export const ME_FALLBACK = { id: null, name: "mystery guest", photo_url: null };

export const useSwipe = () => {
  const me = getActivePet();
  const go = useNavigate();
  const [match, setMatch] = useState(null);
  const send = async (pet, action) => {
    try {
      const { data } = await http.post("/swipe", { device_id: deviceId(), swiper_pet_id: me?.id || null, target_pet_id: pet.id, action, demo: isDemo() });
      (data.new_badges || []).forEach(badgeNote);
      if (action !== "pass") ping("sniff");
      if (data.match) { setMatch({ id: data.match_id, pet }); maybeEmergentToast(data.match_count); }
      if (data.no_pet) {
        const n = Number(sessionStorage.getItem("sniffr_petless_swipes") || 0) + 1;
        sessionStorage.setItem("sniffr_petless_swipes", String(n));
        if (n % 5 === 0 && !sessionStorage.getItem("sniffr_addpet_toast")) {
          sessionStorage.setItem("sniffr_addpet_toast", "1");
          toast(<button type="button" data-testid="toast-add-pet" onClick={() => go("/my-pet")} className="bg-transparent border-0 p-0 cursor-pointer text-left text-[17px] text-[var(--ink)]">Sniffs saved. Add your pet to match →</button>, { duration: 6000 });
        }
      }
      return data;
    } catch (e) { toast.error(errMsg(e)); return null; }
  };
  return { me, match, setMatch, send };
};

const Opt = ({ on, onClick, testId, children }) => <Tag on={on} data-testid={testId} onClick={onClick}>{children}</Tag>;
const SPECIES = [["", "all pets"], ["dog", "dogs"], ["cat", "cats"], ["bunny", "bunnies"], ["other", "others"]];
const countOn = (f, pack) => (f.radius < 30 ? 1 : 0) + (f.species ? 1 : 0) + (f.looking ? 1 : 0) + (pack ? 1 : 0);
// one small dropdown instead of a row of chips; nothing changes until "apply"
const FilterMenu = ({ onClose, pack, filters, onApply }) => {
  const [packs, setPacks] = useState([]);
  const [f, setF] = useState(filters);
  const [pk, setPk] = useState(pack);
  const box = useRef(null);
  useEffect(() => { http.get("/packs").then((r) => setPacks(r.data)).catch(() => {}); }, []);
  useEffect(() => {
    const out = (e) => { if (!box.current?.contains(e.target) && !e.target.closest?.('[data-testid="btn-filters"]')) onClose(); };
    const esc = (e) => e.key === "Escape" && onClose();
    document.addEventListener("pointerdown", out); window.addEventListener("keydown", esc);
    return () => { document.removeEventListener("pointerdown", out); window.removeEventListener("keydown", esc); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div ref={box} data-testid="deck-filter-menu" role="dialog" aria-label="filters" className="filter-menu">
      <p className="kicker">Distance</p>
      <div className="fm-row">
        <Opt testId="filter-radius-near" on={f.radius < 30} onClick={() => setF({ ...f, radius: 5 })}>near me</Opt>
        <Opt testId="filter-radius-city" on={f.radius >= 30} onClick={() => setF({ ...f, radius: 30 })}>my whole city</Opt>
      </div>
      <p className="kicker">Species</p>
      <div className="fm-row">{SPECIES.map(([v, l]) => <Opt key={l} testId={`filter-species-${v || "all"}`} on={f.species === v} onClick={() => setF({ ...f, species: v })}>{l}</Opt>)}</div>
      <p className="kicker">Looking for</p>
      <div className="fm-row">{["", ...LOOKING].map((v) => <Opt key={v || "any"} testId={`filter-looking-${(v || "any").replace(/ /g, "-")}`} on={f.looking === v} onClick={() => setF({ ...f, looking: v })}>{v || "any"}</Opt>)}</div>
      {packs.map((p) => (
        <div key={p.key} className="fm-toggle">
          <span className="min-w-0"><span className="f-display text-[19px] block">{p.label}</span><span className="caption !text-[14px] block">{p.note}</span></span>
          <button type="button" role="switch" aria-checked={pk === p.key} aria-label={p.label} data-testid={`deck-mode-${p.key}`} onClick={() => setPk(pk === p.key ? "" : p.key)} className={`switch ${pk === p.key ? "is-on" : ""}`}><i /></button>
        </div>
      ))}
      <div className="fm-foot">
        <button type="button" data-testid="filter-clear" className="btn-text" onClick={() => { setF({ ...f, radius: 30, species: "", looking: "" }); setPk(""); }}>clear</button>
        <button type="button" data-testid="filter-apply" className="btn" onClick={() => onApply(f, pk)}>apply</button>
      </div>
    </div>
  );
};

const MoreSheet = ({ pet, onClose }) => {
  const nav = useNavigate();
  const copy = async () => { try { await navigator.clipboard.writeText(shareLink("pet", pet.id)); toast.success("link copied"); } catch { toast(shareLink("pet", pet.id)); } };
  return (
    <Sheet open={!!pet} onClose={onClose} title={pet ? `${pet.name}` : ""} testId="card-more-sheet">
      {pet && (
        <div className="flex flex-col items-start gap-3">
          <button data-testid="more-view-profile" onClick={() => nav(`/pet/${pet.id}`)} className="btn">view full profile</button>
          <button data-testid="more-copy-link" onClick={copy} className="btn">copy {pet.name}'s link</button>
          <p className="caption mt-1">owner: {pet.owner_name || "a very proud human"} · {pet.is_seed ? "demo pet" : "real pet"}</p>
        </div>
      )}
    </Sheet>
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
  const { signedIn } = useSignedIn();
  const allowed = signedIn || isDemo();
  const [gate, setGate] = useState(false);
  const params = () => ({ device_id: deviceId(), ...packParam(), ...deckGeoParams() });
  const area = useArea();
  useNearby(area); // starts the parks + places lookup as soon as the page opens, on phones too
  const [askLoc, setAskLoc] = useState(!area && !sessionStorage.getItem("sniffr_loc_asked"));
  const [filt, setFilt] = useState(getFilters());
  const [q, setQ] = useSearchParams();
  const view = q.get("view") === "map" ? "map" : "deck";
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
      .then(({ data: p }) => setActivePet({ id: p.id, name: p.name, photo_url: p.photo_url, species: p.species, crop: p.crop, frame: p.frame })).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const applyFilters = (f, key) => {
    setFilters(false);
    const same = f.radius === filt.radius && f.species === filt.species && f.looking === filt.looking;
    if (key !== pack) { setPack(key); setPackState(key); }
    if (!same) onFilters(f); else if (key !== pack) reload();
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
  const phone = w < 1024;
  const [sheet, setSheet] = useState(null);
  const openChat = (id) => (allowed ? nav(`/chat/${id}`) : setGate(id));
  useEffect(() => {
    if (phone) return undefined;
    const on = (e) => {
      if (["INPUT", "TEXTAREA"].includes(e.target.tagName) || e.target.isContentEditable) return;
      if (match && e.key === "Enter") { e.preventDefault(); const id = match.id; setMatch(null); openChat(id); return; }
      if (match || filters || more || gate || askLoc || view === "map") return;
      const k = { ArrowLeft: "pass", ArrowRight: "sniff", ArrowUp: "treat" }[e.key];
      if (k) { e.preventDefault(); top.current?.fly(k); }
      if (e.key === " ") { e.preventDefault(); top.current?.flip(); }
    };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const areaName = area && !["your area", "near you", "unknown"].includes(area.area) ? area.area : "your patch";
  const nOn = countOn(filt, pack);
  const overlays = (
    <>
      {createPortal(<AnimatePresence>
        {match && <MatchScreen me={me || ME_FALLBACK} pet={match.pet} onClose={() => setMatch(null)} onReport={() => nav(`/match/${match.id}`)} onChat={() => { const id = match.id; setMatch(null); openChat(id); }} />}
      </AnimatePresence>, document.body)}
      <LocationCard open={askLoc} onDone={() => { sessionStorage.setItem("sniffr_loc_asked", "1"); setAskLoc(false); }} onClose={() => { sessionStorage.setItem("sniffr_loc_asked", "1"); setAskLoc(false); }} />
      <SignInModal open={!!gate} next={typeof gate === "string" ? `/chat/${gate}` : "/inbox"} onClose={() => setGate(false)} />
    </>
  );
  if (view === "map") return (
    <Frame app wide full>
      <div data-testid="near-you-page" className="h-full w-full">
        <Suspense fallback={<div className="h-full flex items-center justify-center"><Loading /></div>}><SnapMap area={area} send={send} onCards={() => setView("deck")} onAskCity={() => setAskLoc(true)} allowed={allowed} onGate={() => setGate(true)} /></Suspense>
      </div>
      {overlays}
    </Frame>
  );
  return (
    <Frame app wide edge clear>
      <div data-testid="near-you-page" className="h-full flex flex-col wrap !px-4 md:!px-8">
        <header data-testid="near-you-header" className="shrink-0 pt-3 lg:pt-[2vh] pb-2 -mx-4 px-4 md:-mx-8 md:px-8 bg-[color-mix(in_srgb,var(--paper)_90%,transparent)] lg:bg-transparent lg:flex lg:items-end lg:justify-between lg:gap-6">
          <div className="min-w-0"><p className="kicker flex items-center gap-3 min-w-0"><span data-testid="near-you-area" className="truncate">Near you · {areaName}</span>
            <button type="button" data-testid="btn-change-location" onClick={() => setAskLoc(true)} className="btn-text shrink-0">{area ? "change" : "set location"}</button>
          </p>
          <div data-testid="deck-filter-row" className="relative mt-1 flex items-center flex-wrap gap-x-4 gap-y-2">
            <h1 data-testid="near-you-title" className="t-h2 !text-[30px]">Who's <em>sniffing</em> around</h1>
            <button type="button" data-testid="btn-filters" aria-haspopup="dialog" aria-expanded={filters} onClick={() => setFilters((o) => !o)} className="btn btn-sm"><SlidersHorizontal size={15} />filters{nOn > 0 && <span data-testid="filters-count"> · {nOn}</span>}</button>
            {phone && <button type="button" className="btn-text" data-testid="open-most-sniffed" onClick={() => setSheet("top")}>most sniffed</button>}
            {phone && <button type="button" className="btn-text" data-testid="open-parks" onClick={() => setSheet("parks")}>parks &amp; map</button>}
            {filters && <FilterMenu onClose={() => setFilters(false)} pack={pack} filters={filt} onApply={applyFilters} />}
          </div></div>
        </header>
        <div className="flex-1 min-h-0 grid lg:grid-cols-[280px_minmax(0,1fr)_300px] gap-8 lg:gap-6 mt-2 lg:mt-[1.2vh] pb-2">
          {!phone && <aside data-testid="near-you-left" className="panel !bg-[var(--paper)] min-h-0 overflow-hidden"><div className="scroll-panel near-col h-full p-5"><MostSniffed /></div></aside>}
          <main data-testid="swipe-deck-container" className="min-h-0 flex flex-col w-full max-w-[460px] lg:max-w-[min(100%,max(460px,52vh))] mx-auto">
            {(
              <>
                <div className="relative flex-1 min-h-[200px] mt-10 lg:mt-[6.4vh]">
                  {deck && deck[0] && <Ledge art="ledge-cat-rolling" e={0.97} className="deck-ledge" />}
                  {deck === null && <div className="absolute inset-0 flex items-center justify-center"><Loading /></div>}
                  {deck && deck.length === 0 && (
                    <div data-testid="deck-empty" className="absolute inset-0 panel !bg-[var(--paper)] flex flex-col items-center justify-center overflow-y-auto">
                      <EmptyState line={area && filt.radius < 30 ? "Nobody new this close. Try a wider walk." : "You sniffed everyone. Go touch some grass."} action="see the top 10" onAction={() => nav("/top")} peek={area && filt.radius < 30 ? null : "tabby"} />
                      {area && filt.radius < 30 && <button type="button" data-testid="btn-widen-radius" onClick={() => onFilters({ ...filt, radius: 30 })} className="btn btn-red mb-6"><Peek pet="tabby" />show my whole city</button>}
                    </div>
                  )}
                  {deck && deck[1] && <UnderCard key={`u-${deck[1].id}`} pet={deck[1]} />}
                  {deck && deck[0] && <TopCard key={deck[0].id} ref={top} pet={deck[0]} onDone={onDone} onMore={setMore} />}
                </div>
                {deck?.length > 0 && <div data-testid="swipe-actions" className="shrink-0 pt-3 pb-1 -mx-4 px-4 lg:mx-0 lg:px-0 bg-[color-mix(in_srgb,var(--paper)_90%,transparent)] lg:bg-transparent"><SwipeButtons small={!phone && window.innerHeight < 880} onAction={(a) => top.current?.fly(a)} /></div>}
              </>
            )}
            {!phone && window.innerHeight >= 880 && view !== "map" && deck?.length > 0 && <p data-testid="keyboard-hint" className="caption text-center mt-3">← pass · → sniff · ↑ super treat · space flip</p>}
          </main>
          {!phone && <aside data-testid="near-you-right" className="panel !bg-[var(--paper)] min-h-0 overflow-hidden"><div className="scroll-panel near-col h-full p-5"><ParksCol onMap={() => setView("map")} /></div></aside>}
        </div>
      </div>
      <Sheet open={sheet === "top"} onClose={() => setSheet(null)} title="Most sniffed" testId="most-sniffed-sheet"><MostSniffed /></Sheet>
      <Sheet open={sheet === "parks"} onClose={() => setSheet(null)} title="Parks" testId="parks-sheet"><ParksCol onMap={() => { setSheet(null); setView("map"); }} /></Sheet>
      {overlays}
      <MoreSheet pet={more} onClose={() => setMore(null)} />
    </Frame>
  );
}
