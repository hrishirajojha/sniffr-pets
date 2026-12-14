import { Paw } from "../components/Doodles";
import { useEffect, useRef, useState } from "react";
import { useParams, useNavigate, Link } from "react-router-dom";
import { createPortal } from "react-dom";
import { AnimatePresence } from "framer-motion";
import { toast } from "@/lib/toast";
import Frame, { useWidth } from "../components/Frame";
import { PetFrame, THEMES, themeOf, themeColor } from "../components/PetFrame";
import { SwipeButtons } from "../components/SwipeDeck";
import { MatchScreen } from "../components/MatchScreen";
import { StickerBook } from "../components/StickerBook";
import { AdjustOverlay } from "../components/PhotoAdjust";
import { ShareDialog, cardFor } from "../components/share/StoryCard";
import { Sheet } from "../components/Sheet";
import { EmptyState, Loading, Tag, Peek } from "../components/Kit";
import { shrinkPhoto } from "../lib/photo";
import { http, deviceId, shareLink, getActivePet, setActivePet, errMsg, ev, imgSrc, thumbSrc } from "../lib/api";
import { deckGeoParams, useArea } from "../lib/theme";
import { ping } from "../lib/hooks";
import { autoCrop, cropCss } from "../lib/crop";
import { useSwipe, ME_FALLBACK } from "./Swipe";

const active = (p) => ({ id: p.id, name: p.name, photo_url: p.photo_url, species: p.species, crop: p.crop, frame: p.frame });

const Facts = ({ rows, tight }) => (
  <dl data-testid="pet-facts" className={`border-t border-[var(--rule)] ${tight ? "mt-[1.2vh]" : "mt-6"} ${tight && rows.length > 4 ? (window.innerHeight < 800 ? "facts-3 grid grid-cols-3 gap-x-4" : "grid grid-cols-2 gap-x-5") : ""}`}>
    {rows.map(([k, v, id]) => (
      <div key={k} className={`flex items-baseline justify-between gap-4 border-b border-[var(--rule)] ${tight ? "py-[0.2vh]" : "py-2.5"}`}>
        <dt className="text-[16px] text-[var(--ink-2)]">{k}</dt><dd data-testid={id} className="text-[16px] font-medium text-right">{v}</dd>
      </div>
    ))}
  </dl>
);

const Field = ({ label, children }) => <label className="block"><span className="text-[16px] font-medium text-[var(--ink-2)]">{label}</span>{children}</label>;

const EditSheet = ({ pet, open, onClose, onSaved }) => {
  const [f, setF] = useState(null);
  const [busy, setBusy] = useState(false);
  const [errs, setErrs] = useState({});
  useEffect(() => { if (open) setErrs({}); if (open) setF({ name: pet.name, breed: pet.breed || "", age: String(pet.age ?? ""), area: pet.area || "", fav_park: pet.fav_park || "", motto: pet.motto || "", q: [0, 1, 2].map((i) => (pet.traits || [])[i] || "") }); }, [open, pet]);
  if (!f) return null;
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });
  const save = async () => {
    const traits = f.q.map((x) => x.trim()).filter(Boolean);
    if (new Set(traits.map((t) => t.toLowerCase())).size !== traits.length) return toast("Each quirk can only be picked once.");
    const e = {};
    if (!f.name.trim()) e.name = "Your pet needs a name";
    if (f.age === "" || Number.isNaN(Number(f.age))) e.age = "Your pet needs an age";
    setErrs(e);
    const k = Object.keys(e)[0];
    if (k) return document.querySelector(`[data-testid="edit-${k}"]`)?.focus();
    setBusy(true);
    try {
      const { data } = await http.post(`/pets/${pet.id}/settings`, { device_id: deviceId(), name: f.name.trim(), breed: f.breed, age: Number(f.age), area: f.area, fav_park: f.fav_park, motto: f.motto, traits });
      onSaved(data); ping("edit"); onClose();
    } catch (e) { toast(errMsg(e, "Couldn't save that. Try again.")); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="Edit profile" testId="edit-profile-sheet">
      <div className="grid sm:grid-cols-2 gap-4">
        <Field label="Name"><input data-testid="edit-name" className="field mt-1 w-full" maxLength={40} placeholder="e.g. Biscuit" aria-invalid={!!errs.name} value={f.name} onChange={set("name")} />{errs.name && <p role="alert" data-testid="edit-error-name" className="field-err">{errs.name}</p>}</Field>
        <Field label="Breed"><input data-testid="edit-breed" className="field mt-1 w-full" maxLength={60} placeholder="e.g. indie, golden retriever" value={f.breed} onChange={set("breed")} /></Field>
        <Field label="Age (years)"><input data-testid="edit-age" className="field mt-1 w-full" inputMode="decimal" placeholder="e.g. 3" aria-invalid={!!errs.age} value={f.age} onChange={set("age")} />{errs.age && <p role="alert" data-testid="edit-error-age" className="field-err">{errs.age}</p>}</Field>
        <Field label="Area"><input data-testid="edit-area" className="field mt-1 w-full" maxLength={80} placeholder="e.g. Indiranagar" value={f.area} onChange={set("area")} /></Field>
        <Field label="Favourite park"><input data-testid="edit-fav-park" className="field mt-1 w-full" maxLength={60} placeholder="e.g. Cubbon Park" value={f.fav_park} onChange={set("fav_park")} /></Field>
        <Field label="Motto"><input data-testid="edit-motto" className="field mt-1 w-full" maxLength={80} placeholder="e.g. zoomies at 9pm sharp" value={f.motto} onChange={set("motto")} /></Field>
        {f.q.map((v, i) => <Field key={i} label={`Quirk ${i + 1}`}><input data-testid={`edit-quirk-${i}`} className="field mt-1 w-full" maxLength={40} placeholder="e.g. steals socks" value={v} onChange={(e) => setF({ ...f, q: f.q.map((x, k) => (k === i ? e.target.value : x)) })} /></Field>)}
      </div>
      <div className="mt-6 flex gap-3 btn-level">
        <button type="button" data-testid="edit-save-btn" disabled={busy} onClick={save} className="btn btn-red">{busy ? "fetching…" : "save"}</button>
        <button type="button" data-testid="edit-cancel-btn" onClick={onClose} className="btn">cancel</button>
      </div>
    </Sheet>
  );
};

const OwnerActions = ({ pet, onPet, onShare, slot }) => {
  const nav = useNavigate();
  const [adjust, setAdjust] = useState(false);
  const [edit, setEdit] = useState(false);
  const [showDist, setShowDist] = useState(pet.show_distance !== false);
  const link = shareLink("pet", pet.id);
  const saved = (p) => { onPet(p); if (getActivePet()?.id === p.id) setActivePet(active(p)); };
  const toggleDist = async () => {
    const v = !showDist; setShowDist(v);
    try { await http.post(`/pets/${pet.id}/settings`, { device_id: deviceId(), show_distance: v }); } catch { setShowDist(!v); toast("Couldn't save that."); }
  };
  const fileRef = useRef(null);
  const [busy2, setBusy2] = useState(false);
  const photo2 = (pet.photos || []).find((x) => x && x !== pet.photo_url);
  const setSecond = async (body, done) => {
    setBusy2(true);
    try { const { data } = await http.post(`/pets/${pet.id}/settings`, { device_id: deviceId(), ...body }); saved(data); toast(done); }
    catch (e) { toast(errMsg(e, "Couldn't save that photo. Try another one.")); }
    setBusy2(false);
  };
  const pickSecond = async (e) => {
    const file = e.target.files?.[0]; e.target.value = "";
    if (!file) return;
    setBusy2(true);
    try {
      const { blob } = await shrinkPhoto(file);
      const fd = new FormData(); fd.append("file", blob, "pet.webp");
      const { data } = await http.post("/upload", fd, { timeout: 60000 });
      await setSecond({ photo2: data.photo_url, photo2_crop: await autoCrop(imgSrc(data.photo_url)) }, "Second photo added.");
    } catch (err) { toast(errMsg(err, "That photo didn't upload. Try another one.")); setBusy2(false); }
  };
  // laptops: the main buttons sit under the quirks, where a visitor sees the swipe row
  const main = (node) => (slot === undefined ? node : slot ? createPortal(node, slot) : null);
  const copy = async () => { ev("share_clicked", "copy"); try { await navigator.clipboard.writeText(link); toast("Link copied."); } catch { toast(link); } };
  return (
    <div data-testid="owner-pet-view">
      {slot === undefined && <PhoneBar testId="pet-owner-bar">
        <button type="button" data-testid="adjust-photo-btn" className="btn" onClick={() => setAdjust(true)}>adjust photo</button>
        <button type="button" data-testid="edit-profile-btn" className="btn" onClick={() => setEdit(true)}>edit profile</button>
      </PhoneBar>}
      {main(<div data-testid="owner-main-actions" className="pet-actions pb-1">
      {slot !== undefined && <div className="mt-6 flex flex-wrap gap-3">
        <button type="button" data-testid="adjust-photo-btn" className="btn" onClick={() => setAdjust(true)}>adjust photo</button>
        <button type="button" data-testid="edit-profile-btn" className="btn" onClick={() => setEdit(true)}>edit profile</button>
        </div>}
      <div><button type="button" data-testid="pet-share-card-btn" className="btn btn-red" onClick={onShare}><Peek pet="indie" />share card</button></div>
      </div>)}
      <div data-testid="owner-side-column" className="side-col max-lg:mt-6">
        <div data-testid="side-sec-swipe" className="side-sec">
          <div className="side-row"><button type="button" data-testid="btn-swipe-as-pet" onClick={() => { setActivePet(active(pet)); nav("/swipe?view=cards"); }} className="btn">{getActivePet()?.id === pet.id ? `keep swiping as ${pet.name}` : `swipe as ${pet.name}`}</button></div>
        </div>
        <div data-testid="second-photo" className="side-sec">
          <p className="kicker">Second photo</p>
          <p className="caption !text-[16px] lg:hidden">{photo2 ? "Shown on your meet-my-pet card." : "Add one more shot for your meet-my-pet card."}</p>
          <div className="side-row">
            {photo2 && <span className="w-10 h-10 shrink-0 overflow-hidden border border-[var(--rule)]"><img data-testid="second-photo-thumb" src={thumbSrc(photo2)} alt="" width="40" height="40" loading="lazy" className="w-full h-full" style={cropCss(pet.photo2_crop)} /></span>}
            <button type="button" data-testid="second-photo-btn" disabled={busy2} onClick={() => fileRef.current?.click()} className="btn">{busy2 ? "fetching…" : photo2 ? "change photo" : "add a second photo"}</button>
            {photo2 && <button type="button" data-testid="second-photo-remove" disabled={busy2} onClick={() => setSecond({ photo2: "" }, "Second photo removed.")} className="btn btn-danger">remove</button>}
          </div>
          <input ref={fileRef} data-testid="second-photo-input" type="file" accept="image/*" className="hidden" onChange={pickSecond} />
        </div>
        <div data-testid="side-sec-link" className="side-sec">
          <p className="kicker">Fan club link</p>
          <div className="side-row !flex-nowrap">
            <p data-testid="pet-share-link" className="text-[16px] text-[var(--ink-2)] truncate flex-1 min-w-0" title={link}>{link}</p>
            <button type="button" data-testid="btn-copy-pet-link" onClick={copy} className="btn shrink-0">copy link</button>
          </div>
        </div>
        <div data-testid="side-sec-more" className="side-sec">
          <p className="kicker">More pets</p>
          <div className="side-row"><Link to="/create" data-testid="btn-add-another-pet" className="btn">add another pet</Link></div>
        </div>
        <div data-testid="pet-profile-settings" className="side-sec">
          <p className="kicker">Privacy</p>
          <div className="side-row !flex-nowrap justify-between">
            <span id="dist-label" className="flex flex-1 items-center gap-2 text-[17px] min-w-0"><Paw size={16} className="shrink-0" /><span className="truncate">show my distance</span></span>
            <button type="button" data-testid="toggle-show-distance" role="switch" aria-checked={showDist} aria-labelledby="dist-label" onClick={toggleDist} className={`switch ${showDist ? "is-on" : ""}`}><i /></button>
          </div>
          <p className="caption !text-[16px] lg:hidden">Others only see a rough bucket like "~2 km".</p>
        </div>
      </div>
      {adjust && <AdjustOverlay pet={pet} onClose={() => setAdjust(false)} onSaved={saved} />}
      <EditSheet pet={pet} open={edit} onClose={() => setEdit(false)} onSaved={saved} />
    </div>
  );
};

// phones: the main row rides in a small paper bar pinned above the face strip
const PhoneBar = ({ children, testId }) => createPortal(<div data-testid={testId} className="pet-bar">{children}</div>, document.body);
const VisitorActions = ({ pet, onShare }) => {
  const phone = useWidth() < 1024;
  const nav = useNavigate();
  const [result, setResult] = useState(null);
  const { me, match, setMatch, send } = useSwipe();
  const act = async (action) => { setResult({ action }); const d = await send(pet, action); if (d?.already) setResult({ action, already: true }); };
  return (
    <div data-testid="public-pet-container" className="mt-6 pb-1">
      {!result ? (phone ? <PhoneBar testId="pet-swipe-bar"><SwipeButtons small onAction={act} /></PhoneBar> : <div className="flex justify-start"><SwipeButtons onAction={act} /></div>) : (
        <div data-testid="public-swipe-result" className="panel p-5">
          <p className="f-display text-[28px] leading-tight">{result.already ? "You already voted." : result.action === "pass" ? "Noted. Ouch." : result.action === "treat" ? "Super treat sent." : "Sniff sent."}</p>
          <p className="caption mt-1">{pet.name} will hear about this.</p>
          <div className="mt-4 flex flex-wrap gap-3">
            <button type="button" data-testid="btn-sniff-public-pet" onClick={() => nav("/swipe?view=cards")} className="btn">keep swiping</button>
            {!me && <Link to="/create" data-testid="pet-make-profile" className="btn">make my pet's profile</Link>}
          </div>
        </div>
      )}
      <div><button type="button" data-testid="pet-share-card-btn" className="btn btn-red share-under" onClick={onShare}><Peek pet="indie" />share card</button></div>
      {createPortal(<AnimatePresence>
        {match && <MatchScreen me={me || ME_FALLBACK} pet={match.pet} onClose={() => setMatch(null)} onReport={() => nav(`/match/${match.id}`)} onChat={() => nav(`/chat/${match.id}`)} />}
      </AnimatePresence>, document.body)}
    </div>
  );
};

const MorePets = ({ pet, compact = false }) => {
  const area = useArea();
  const [pets, setPets] = useState(null);
  useEffect(() => {
    const pick = (list) => list.filter((p) => p.id !== pet.id && p.photo_url).slice(0, 3);
    http.get("/deck", { params: { device_id: deviceId(), limit: 8, ...deckGeoParams() } }).then((r) => pick(r.data))
      .then((l) => (l.length === 3 ? l : http.get("/leaderboard").then((r) => pick(r.data)))).then(setPets).catch(() => setPets([]));
  }, [pet.id]);
  const where = area && !["your area", "near you", "unknown"].includes(area.area) ? area.area : pet.area || "you";
  if (!pets?.length) return null;
  if (compact) return (
    <section data-testid="more-pets" className="shrink-0 mt-3 pt-3 border-t border-[var(--rule)] flex items-center gap-5">
      <p className="kicker shrink-0">More pets near {where}</p>
      {pets.map((p) => <Link key={p.id} to={`/pet/${p.id}`} data-testid={`more-pet-${p.id}`} className="flex items-center gap-2 min-w-0"><PetFrame pet={p} size="sm" style={{ "--pf-w": "48px" }} /><span className="f-display text-[20px] leading-none truncate">{p.name}</span></Link>)}
    </section>
  );
  return (
    <section data-testid="more-pets" className="mt-16 pt-10 border-t border-[var(--rule)]">
      <p className="kicker">Keep sniffing</p>
      <h2 className="t-h3 mt-3">More pets near <em>{where}</em></h2>
      <div className="mt-8 grid grid-cols-1 sm:grid-cols-3 gap-10">
        {pets.map((p) => (
          <Link key={p.id} to={`/pet/${p.id}`} data-testid={`more-pet-${p.id}`} className="flex flex-col items-center text-center">
            <PetFrame pet={p} size="md" />
            <span className="f-display text-[28px] leading-none mt-4">{p.name}</span>
            <span className="caption mt-1">{[p.near || p.distance, p.breed || p.species].filter(Boolean).join(" · ")}</span>
          </Link>
        ))}
      </div>
    </section>
  );
};

export default function PetPage() {
  const { id } = useParams();
  const nav = useNavigate();
  const [pet, setPet] = useState(null);
  const [missing, setMissing] = useState(false);
  const [share, setShare] = useState(false);
  useEffect(() => {
    setPet(null); setMissing(false);
    http.get(`/pets/${id}`, { params: { device_id: deviceId() } }).then((r) => {
      setPet(r.data);
      if (r.data.is_owner && getActivePet()?.id === r.data.id) setActivePet(active(r.data));
    }).catch(() => { setMissing(true); if (getActivePet()?.id === id) setActivePet(null); });
  }, [id]);
  const facts = pet && [
    ["Breed", pet.breed || pet.species], ["Age", `${pet.age} yrs`], ["Area", pet.area || "keeps it a secret"], ["Favourite park", pet.fav_park || "still deciding"],
    ["Sniffs this week", pet.weekly_sniffs ?? 0, "pet-weekly-sniffs"],
    ...(pet.is_owner ? [["Sniffs, all time", pet.sniffs, "pet-sniff-counter-stat"], ["Super treats", pet.super_treats, "pet-treat-counter-stat"], ["Matches", pet.matches, "pet-match-counter-stat"], ["Chats", pet.chats || 0, "pet-chat-counter-stat"]] : []),
  ];
  const motto = pet && (pet.motto || (pet.bio || "").split("\n")[0]);
  const desk = useWidth() >= 1024;
  const [slot, setSlot] = useState(null);
  // big screens: everything scales with the height and sits in the middle
  const tall = desk && window.innerHeight >= 1000, zoom = tall ? Math.min(1.5, window.innerHeight / 1000) : undefined;
  const more = pet && (
    <>
      <Facts rows={facts} tight={desk} />
      {(pet.traits || []).length > 0 && <ul data-testid="pet-quirks" style={{ zoom }} className={`labels mt-5 lg:mt-[1.6vh] flex gap-2 ${desk && window.innerHeight < 800 ? "flex-nowrap overflow-x-auto hide-scroll" : "flex-wrap"}`}>{pet.traits.slice(0, 3).map((t) => <li key={t} className="tag">{t}</li>)}</ul>}
    </>
  );
  return (
    <Frame wide>
      <div data-testid="pet-page" className="wrap pt-8 pb-[150px] lg:pt-3 lg:pb-1 lg:h-full"><div className="paper-panel p-5 lg:px-5 lg:py-[1.4vh] lg:h-full">
        {missing && <EmptyState testId="pet-missing" line="This pet ran off. No profile here." action="see who's near you" onAction={() => nav("/swipe?view=cards")} />}
        {!pet && !missing && <div className="py-24 flex justify-center"><Loading /></div>}
        {pet && (
          <>
            <div className={`grid lg:grid-cols-[auto_minmax(0,1fr)] gap-6 lg:gap-8 items-start lg:items-stretch lg:h-full ${tall ? "pet-tall lg:!gap-[4vh] lg:justify-center lg:!grid-cols-[auto_minmax(0,max-content)]" : ""}`}>
              <div className="flex justify-center items-center min-h-0"><PetFrame testId="pet-page-frame" pet={pet} size="xl" style={{ "--pf-w": tall ? "min(calc((100vh - 108px - clamp(70px, 11vh, 120px)) * 0.56), 36vw)" : desk ? "clamp(256px, 41.6vh, 496px)" : "min(460px, 100%, 31vh)" }} /></div>
              <div className={`min-w-0 min-h-0 lg:flex lg:flex-col ${tall ? "lg:justify-center" : ""}`}>
                <div className={`${tall ? "" : "lg:flex-1"} lg:min-h-0 lg:overflow-y-auto hide-scroll ${pet.is_owner ? `lg:grid lg:gap-8 ${tall ? "lg:grid-cols-[minmax(0,auto)_240px]" : "lg:grid-cols-[minmax(0,620px)_minmax(240px,1fr)]"}` : ""}`}>
                  <div data-testid="pet-info" className="min-w-0 lg:max-w-[620px]" style={tall ? { maxWidth: "min(46vw, 58vh)" } : undefined}>
                    <p data-testid="pet-kicker" className="kicker">{[pet.near || pet.distance, pet.breed || pet.species, `${pet.age} yrs`].filter(Boolean).join(" · ")}</p>
                    <h1 data-testid="pet-name" className="t-h1 mt-3 lg:mt-0 break-words">{pet.name}</h1>
                    {motto && <p data-testid="pet-motto" className="f-display italic text-[24px] lg:text-[clamp(18px,2.8vh,24px)] leading-[1.25] mt-4 lg:mt-1">{motto}</p>}
                    {more}
                    {pet.is_owner ? (desk && <div ref={setSlot} style={{ zoom }} />) : <div className="pet-actions" style={{ zoom }}><VisitorActions pet={pet} onShare={() => setShare(true)} /></div>}
                  </div>
                  {pet.is_owner && <div className="min-w-0 pet-actions"><OwnerActions pet={pet} onPet={setPet} onShare={() => setShare(true)} slot={desk ? slot : undefined} /></div>}
                </div>
                {desk && <div style={{ zoom }}><StickerBook pet={pet} own={pet.is_owner} compact /></div>}
                {desk && window.innerHeight >= 960 && <div style={{ zoom }}><MorePets pet={pet} compact /></div>}
              </div>
            </div>
            {!desk && <StickerBook pet={pet} own={pet.is_owner} />}
            {!desk && <MorePets pet={pet} />}
            <ShareDialog card={share ? cardFor.pet(pet) : null} open={share} onClose={() => setShare(false)} name={`sniffr-${pet.name}`} />
          </>
        )}
      </div></div>
    </Frame>
  );
}
