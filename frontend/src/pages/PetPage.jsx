import { useEffect, useRef, useState } from "react";
import { StickerBook } from "../components/StickerBook";
import { PawSpinner } from "../components/PetBits";
import { useParams, useNavigate, Link } from "react-router-dom";
import { AnimatePresence } from "framer-motion";
import { toast } from "sonner";
import { Link2 } from "lucide-react";
import Frame, { Wordmark, BackButton } from "../components/Frame";
import { createPortal } from "react-dom";
import { TopCard, SwipeButtons } from "../components/SwipeDeck";
import { MatchScreen } from "../components/MatchScreen";
import { Leaderboard } from "../components/Leaderboard";
import { PetCard } from "../components/PetCard";
import { Paw, Heart, Star } from "../components/Doodles";
import { http, deviceId, shareLink, getActivePet, setActivePet, ev } from "../lib/api";
import { useSwipe, ME_FALLBACK } from "./Swipe";
import { AdjustOverlay } from "../components/PhotoAdjust";

const Stat = ({ label, value, icon, testId, r }) => (
  <div className="card-paper p-2 text-center" style={{ transform: `rotate(${r}deg)` }}>
    <div className="flex justify-center text-[var(--coral-ink)]">{icon}</div>
    <div data-testid={testId} className="f-display f-hero text-[34px] mt-1">{value}</div>
    <div className="f-mono text-[10px] text-[var(--text-muted)]">{label}</div>
  </div>
);

const OwnerView = ({ pet, onPet }) => {
  const [adjust, setAdjust] = useState(false);
  const nav = useNavigate();
  const link = shareLink("pet", pet.id);
  const [retrying, setRetrying] = useState(false);
  const [showDist, setShowDist] = useState(pet.show_distance !== false);
  const toggleDist = async () => {
    const v = !showDist; setShowDist(v);
    try { await http.post(`/pets/${pet.id}/settings`, { device_id: deviceId(), show_distance: v }); } catch { setShowDist(!v); toast.error("couldn't save that"); }
  };
  const retry = async () => {
    setRetrying(true);
    try { await http.post(`/pets/${pet.id}/retry-cutout`, { device_id: deviceId() }); toast("cutting again. it swaps in by itself."); }
    catch { toast.error("couldn't retry right now"); }
    setRetrying(false);
  };
  const [flip, setFlip] = useState(false);
  const active = getActivePet()?.id === pet.id;
  const copy = async () => { ev("share_clicked", "copy"); try { await navigator.clipboard.writeText(link); toast.success("link copied. go get fans."); } catch { toast(link); } };
  return (
    <div data-testid="owner-pet-view">
      <h1 className="f-display f-hero text-[36px] mt-4">{pet.name}'s <span className="f-serif font-normal text-[var(--coral-ink)]">fan club</span></h1>
      <div className="h-4" />
      <div className="grid grid-cols-4 gap-2">
        <Stat label="sniffs" value={pet.sniffs} icon={<Heart size={22} filled />} testId="pet-sniff-counter-stat" r={-1.5} />
        <Stat label="super treats" value={pet.super_treats} icon={<Star size={22} filled />} testId="pet-treat-counter-stat" r={1} />
        <Stat label="matches" value={pet.matches} icon={<Paw size={22} />} testId="pet-match-counter-stat" r={-0.5} />
        <Stat label="chats" value={pet.chats || 0} icon={<Heart size={22} />} testId="pet-chat-counter-stat" r={1.2} />
      </div>
      <div className="mt-5 bg-[var(--lime)] border-2 border-[var(--edge)] rounded-2xl p-4 shadow-soft -rotate-1">
        <div className="f-marker text-lg">send this to friends so they can swipe on {pet.name}</div>
        <div data-testid="pet-share-link" style={{ textTransform: "none" }} className="f-mono text-[11px] mt-2 bg-[var(--surface)] border-[1.5px] border-[var(--edge)] rounded-lg px-2 py-1.5 truncate">{link}</div>
        <div className="flex gap-2 mt-3">
          <button data-testid="btn-copy-pet-link" onClick={copy} className="btn btn-paper text-sm flex-1 py-2"><Link2 size={15} />copy</button>
          <a data-testid="btn-share-pet-whatsapp" href={`https://wa.me/?text=${encodeURIComponent(`swipe on ${pet.name} on sniffr → ${link}`)}`} target="_blank" rel="noopener noreferrer" onClick={() => ev("share_clicked", "whatsapp")} className="btn btn-paper text-sm flex-1 py-2">whatsapp</a>
          <a data-testid="btn-share-pet-x" href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(`swipe on ${pet.name} on sniffr`)}&url=${encodeURIComponent(link)}`} target="_blank" rel="noopener noreferrer" onClick={() => ev("share_clicked", "x")} className="btn btn-paper text-sm flex-1 py-2">x</a>
        </div>
      </div>
      <div className="relative h-[520px] mt-6" onClick={() => setFlip((x) => !x)}><PetCard pet={pet} flipped={flip} /></div>
      <div className="mt-4 flex justify-center"><button type="button" data-testid="adjust-photo-btn" className="btn" onClick={() => setAdjust(true)}>adjust photo</button></div>
      {adjust && <AdjustOverlay pet={pet} onClose={() => setAdjust(false)} onSaved={(p) => { onPet(p); if (getActivePet()?.id === p.id) setActivePet({ id: p.id, name: p.name, photo_url: p.photo_url, cutout: p.cutout, species: p.species, crop: p.crop, frame: p.frame }); }} />}
      <div className="mt-8 flex flex-col gap-3">
        <button data-testid="btn-swipe-as-pet" onClick={() => { setActivePet({ id: pet.id, name: pet.name, photo_url: pet.photo_url, cutout: pet.cutout, species: pet.species, crop: pet.crop, frame: pet.frame }); nav("/swipe"); }} className="btn btn-red w-full text-lg">
          {active ? `keep swiping as ${pet.name}` : `swipe as ${pet.name}`}
        </button>
        <Link to="/create" data-testid="btn-add-another-pet" className="btn btn-paper w-full">add another pet</Link>
        <div data-testid="pet-profile-settings" className="mt-3 border-t-2 border-dashed border-[var(--border)] pt-4">
          <div className="f-mono text-[11px] text-[var(--text-muted)]">profile settings</div>
          <div className="flex items-center justify-between mt-2">
            <span className="text-sm font-bold">show my distance</span>
            <button data-testid="toggle-show-distance" role="switch" aria-checked={showDist} aria-label="show my distance to other pets" onClick={toggleDist}
              className={`relative w-[60px] h-[44px] rounded-full transition-colors ${showDist ? "bg-[var(--mint)]" : "bg-[var(--surface-2)]"}`}>
              <span className={`absolute top-[7px] w-[30px] h-[30px] rounded-full bg-[var(--surface)] shadow-soft transition-transform ${showDist ? "translate-x-[24px]" : "translate-x-[6px]"} left-0`} />
            </button>
          </div>
          <p className="text-[11.5px] font-bold text-[var(--text-muted)] mt-1">others only ever see a rough bucket like "~2 km". never your address.</p>
        </div>
      </div>
    </div>
  );
};

const VisitorView = ({ pet }) => {
  const nav = useNavigate();
  const top = useRef(null);
  const [result, setResult] = useState(null);
  const { me, match, setMatch, send } = useSwipe();
  const onDone = async (action) => { setResult({ action }); const d = await send(pet, action); if (d?.already) setResult({ action, already: true }); };
  return (
    <div data-testid="public-pet-container">
      <h1 className="f-display f-hero text-[28px] mt-3">{pet.name} wants to be <span className="f-serif font-normal text-[var(--coral-ink)]">sniffed</span></h1>
      <p className="f-mono text-[11px] text-[var(--text-muted)] mt-1">swipe right if they're a good {pet.species}. (they are.)</p>
      <div className="relative h-[440px] mt-3">
        {!result && <TopCard ref={top} pet={pet} onDone={onDone} />}
        {result && (
          <div data-testid="public-swipe-result" className="absolute inset-0 card-paper flex flex-col items-center justify-center text-center p-6">
            <div className="f-display text-3xl">{result.already ? "you already voted" : result.action === "pass" ? "noted. ouch." : result.action === "treat" ? "super treat sent!" : "sniff sent!"}</div>
            <p className="f-marker text-lg mt-2 text-[var(--sky-ink)]">{pet.name} will hear about this.</p>
            <button data-testid="btn-sniff-public-pet" onClick={() => nav("/swipe")} className="btn btn-red mt-5">keep swiping</button>
            {!me && <Link to="/create" className="btn btn-paper mt-3">make my pet's profile</Link>}
          </div>
        )}
      </div>
      {!result && <div className="mt-4"><SwipeButtons onAction={(a) => top.current?.fly(a)} /></div>}
      {createPortal(<AnimatePresence>
        {match && <MatchScreen me={me || ME_FALLBACK} pet={match.pet} onClose={() => setMatch(null)} onReport={() => nav(`/match/${match.id}`)} onChat={() => nav(`/chat/${match.id}`)} />}
      </AnimatePresence>, document.body)}
    </div>
  );
};

export default function PetPage() {
  const { id } = useParams();
  const [pet, setPet] = useState(null);
  const [missing, setMissing] = useState(false);
  useEffect(() => {
    if (pet || !pet) return undefined;
    const t = setInterval(() => http.get(`/pets/${id}`, { params: { device_id: deviceId() } }).then((r) => {
      if (r.data.cutout) { setPet(r.data); if (getActivePet()?.id === r.data.id) setActivePet({ id: r.data.id, name: r.data.name, photo_url: r.data.photo_url, cutout: true, species: r.data.species }); }
    }).catch(() => {}), 4000);
    return () => clearInterval(t);
  }, [pet, id]);

  useEffect(() => {
    setPet(null);
    http.get(`/pets/${id}`, { params: { device_id: deviceId() } }).then((r) => {
      setPet(r.data);
      const p = r.data;
      if (p.is_owner && getActivePet()?.id === p.id) setActivePet({ id: p.id, name: p.name, photo_url: p.photo_url, cutout: p.cutout, species: p.species, crop: p.crop, frame: p.frame });
    }).catch(() => setMissing(true));
  }, [id]);
  return (
    <Frame>
      <div className="px-5 pt-4 pb-10">
        <div className="flex items-center gap-3"><BackButton testId="btn-pet-back" /><Wordmark className="text-[28px]" /></div>
        {missing && <div className="card-paper p-6 mt-6 text-center"><p className="f-marker text-xl">this pet ran off. no profile here.</p><Link to="/swipe" className="btn btn-red mt-4">swipe on others</Link></div>}
        {!pet && !missing && <div className="py-24 flex justify-center"><PawSpinner size={26} /></div>}
        {pet && (pet.is_owner ? <OwnerView pet={pet} onPet={setPet} /> : <VisitorView pet={pet} />)}
        {pet && <StickerBook pet={pet} own={pet.is_owner} />}
        <div className="mt-12"><Leaderboard /></div>
      </div>
    </Frame>
  );
}
