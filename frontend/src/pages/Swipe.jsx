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
import { http, deviceId, getActivePet, setActivePet, takeDeck, errMsg, isBhalu, setBhalu } from "../lib/api";

export const ME_FALLBACK = { id: null, name: "mystery guest", photo_url: null };

export const useSwipe = () => {
  const me = getActivePet();
  const [match, setMatch] = useState(null);
  const send = async (pet, action) => {
    try {
      const { data } = await http.post("/swipe", { device_id: deviceId(), swiper_pet_id: me?.id || null, target_pet_id: pet.id, action });
      if (data.match) { setMatch({ id: data.match_id, pet }); maybeEmergentToast(data.match_count); }
      return data;
    } catch (e) { toast.error(errMsg(e)); return null; }
  };
  return { me, match, setMatch, send };
};

const SwipingAs = ({ me }) => me ? (
  <Link to={`/pet/${me.id}`} data-testid="active-pet-badge-trigger" className="flex items-center gap-1.5 bg-white border-2 border-[var(--ink)] rounded-full pl-1 pr-3 py-0.5 shadow-[2px_2px_0_#1B1A17]">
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

  const [bhalu, setBhaluState] = useState(isBhalu());
  const params = () => ({ device_id: deviceId(), ...(isBhalu() ? { pack: "desi" } : {}) });

  useEffect(() => {
    takeDeck().then(setDeck);
    if (me?.id) http.get(`/pets/${me.id}`, { params: { device_id: deviceId() } })
      .then(({ data: p }) => setActivePet({ id: p.id, name: p.name, photo_url: p.photo_url, cutout: p.cutout })).catch(() => {});
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const switchMode = async (on) => {
    if (on === bhalu) return;
    setBhalu(on); setBhaluState(on); setDeck(null);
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
      <div data-testid="swipe-deck-container" className="h-full flex flex-col px-4 pt-4 pb-3">
        <div className="flex items-center justify-between">
          <Wordmark className="text-[28px]" />
          <SwipingAs me={me} />
        </div>
        <div className="flex items-center gap-2 mt-3">
          <button data-testid="deck-mode-everyone" onClick={() => switchMode(false)} className={`pill py-1 text-xs ${!bhalu ? "pill-on" : ""}`}>everyone</button>
          <button data-testid="deck-mode-bhalu" onClick={() => switchMode(true)} className={`pill py-1 text-xs ${bhalu ? "pill-on" : ""}`}>bhalu mode</button>
          {bhalu && <span data-testid="bhalu-mode-note" className="f-marker text-[11px] leading-tight text-[var(--tomato)] -rotate-2">indie dogs, colony cats<br />& chai-stall dates</span>}
        </div>
        <div className="relative flex-1 min-h-[420px] mt-3 mb-4">
          {deck === null && <div className="absolute inset-0 flex items-center justify-center"><Paw size={48} className="pawhop text-[var(--tomato)]" /></div>}
          {deck && deck.length === 0 && (
            <div data-testid="deck-empty" className="absolute inset-0 card-paper flex flex-col items-center justify-center text-center p-6">
              <div className="f-display text-3xl">you sniffed <span className="f-serif font-normal text-[var(--tomato)]">everyone</span></div>
              <p className="f-marker mt-3 text-lg">go touch some grass. come back later.</p>
              <button onClick={() => nav("/top")} className="btn btn-paper mt-5">see the top 10</button>
            </div>
          )}
          {deck && deck[1] && <UnderCard key={`u-${deck[1].id}`} pet={deck[1]} />}
          {deck && deck[0] && <TopCard key={deck[0].id} ref={top} pet={deck[0]} onDone={onDone} />}
        </div>
        <SwipeButtons disabled={!deck?.length} onAction={(a) => top.current?.fly(a)} />
      </div>
      <AnimatePresence>
        {match && <MatchScreen me={me || ME_FALLBACK} pet={match.pet} onClose={() => setMatch(null)} onReport={() => nav(`/match/${match.id}`)} />}
      </AnimatePresence>
    </Frame>
  );
}
