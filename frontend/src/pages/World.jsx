import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams, useLocation, useNavigate } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "@/lib/toast";
import { toPng } from "html-to-image";
import { X, Share2 } from "lucide-react";
import { PetFrame } from "../components/PetFrame";
import Frame, { useWidth, WordmarkText, BackButton } from "../components/Frame";
import { WorldGlobe, SnapGlobe, StillGlobe, useStillGlobe, ccOf, centroid, flyTo } from "../components/WorldGlobe";
import { Sticker } from "../components/Sticker";
import { Modal } from "../components/Modal";
import { Paw } from "../components/Doodles";
import { PawSpinner, SleepingPet, traitIcon } from "../components/PetBits";
import { http, deviceId, errMsg, EMERGENT_URL, ev, thumbSrc } from "../lib/api";
import { getArea } from "../lib/theme";
import { Loading, Peek } from "../components/Kit";

// the globe floats in the open water: 63% of the content height on laptops, centred 57.5% across the left area
const GLOBE_PART = 0.68, GLOBE_PART_M = 0.66, SHIFT = 0.15;
const PADDLERS = [["golden", "l", 2, 32], ["ginger", "l", 5, 57], ["dachshund", "l", 2, 79], ["white-cat", "t", 57, 1], ["corgi", "r", 2, 10], ["tabby", "r", 1, 46], ["calico", "r", 3, 79]];
// small paddling pets round the outer edges; any that would touch the globe is left out
const Paddlers = ({ w, h }) => {
  if (!w || !h) return null;
  const W = w / (1 - SHIFT), ph = Math.min(0.075 * window.innerHeight, 84), pw = ph * 2.1;
  const cx = W * SHIFT + w / 2, cy = h / 2, r = (GLOBE_PART * Math.min(w, h)) / 2 * 1.06 + 12;
  const spots = PADDLERS.map(([n, at, x, y]) => ({ n, left: at === "r" ? W - (x / 100) * W - pw : at === "t" ? (x / 100) * W - pw / 2 : (x / 100) * W, top: (y / 100) * h }))
    .filter((p) => Math.hypot(cx - Math.max(p.left, Math.min(cx, p.left + pw)), cy - Math.max(p.top, Math.min(cy, p.top + ph))) > r);
  return (
    <div data-testid="pond-paddlers" className="absolute inset-0 pointer-events-none" aria-hidden="true">
      {spots.map((p, i) => <img key={p.n} data-testid={`paddler-${p.n}`} src={`/art/paddle-${p.n}.webp`} alt="" draggable="false" className="absolute object-contain"
        style={{ height: ph, width: pw, left: p.left, top: p.top, objectPosition: "center bottom", transform: i % 2 ? "scaleX(-1)" : undefined }} />)}
    </div>
  );
};
// ripples round the bottom of the globe + a faint squashed reflection on the water below it (static)
const Rings = ({ w, h, r, front }) => {
  const cx = w / 2, y = h / 2 + r * 0.8;
  return (
    <svg data-testid={front ? "globe-ripples" : "globe-ripples-back"} width={w} height={h} className={`absolute inset-0 pointer-events-none ${front ? "z-[4]" : ""}`} aria-hidden="true" fill="none" stroke="#FFF8EC" strokeWidth="1.5">
      {[[0.72, 0.45], [0.72 * 1.18, 0.28], [0.72 * 1.18 * 1.18, 0.14]].map(([k, o]) => {
        const rx = r * k, ry = rx * 0.17;
        return front ? <path key={k} d={`M ${cx - rx} ${y} A ${rx} ${ry} 0 0 0 ${cx + rx} ${y}`} strokeOpacity={o} /> : <ellipse key={k} cx={cx} cy={y} rx={rx} ry={ry} strokeOpacity={o} />;
      })}
    </svg>
  );
};
const Reflection = ({ w, h, r, ready }) => {
  const [src, setSrc] = useState(null);
  useEffect(() => {
    if (!ready) return undefined;
    const snap = () => { try { const c = document.querySelector('[data-testid="world-globe-area"] canvas'); if (c) setSrc(c.toDataURL("image/webp", 0.5)); } catch { /* no reflection */ } };
    let t = setTimeout(snap, 1800);
    const again = () => { clearTimeout(t); t = setTimeout(snap, 1400); };
    window.addEventListener("pointerup", again); window.addEventListener("keyup", again);
    return () => { clearTimeout(t); window.removeEventListener("pointerup", again); window.removeEventListener("keyup", again); };
  }, [ready, w, h]);
  if (!src) return null;
  const line = h / 2 + r * 0.94;
  return (
    <div data-testid="globe-reflection" aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ WebkitMaskImage: `linear-gradient(to bottom, transparent ${line}px, #000 ${line + 2}px, transparent ${line + r * 0.55}px)`, maskImage: `linear-gradient(to bottom, transparent ${line}px, #000 ${line + 2}px, transparent ${line + r * 0.55}px)` }}>
      <img src={src} alt="" className="absolute inset-0 w-full h-full" style={{ transformOrigin: `50% ${line}px`, transform: "scaleY(-0.45)", opacity: 0.15, filter: "blur(4px)" }} />
    </div>
  );
};
const REGION = typeof Intl !== "undefined" && Intl.DisplayNames ? new Intl.DisplayNames(["en"], { type: "region" }) : null;
const regionName = (cc) => { if (typeof cc !== "string" || !/^[A-Z]{2}$/.test(cc)) return undefined; try { return REGION?.of(cc) || cc; } catch { return cc; } };

// plain buttons: hover and press are pure CSS, so nothing re-renders until a paw is tapped
const PawRating = ({ onRate }) => (
  <div role="radiogroup" aria-label="rate with paws" className="paw-row flex gap-1.5 justify-center">
    {[1, 2, 3, 4, 5].map((n) => (
      <button key={n} type="button" role="radio" aria-checked="false" aria-label={`${n} paw${n > 1 ? "s" : ""}`} data-testid={`rate-paw-${n}`} onClick={() => onRate(n)}
        className="paw-btn min-tap rounded-full flex items-center justify-center"><Paw size={34} /></button>
    ))}
  </div>
);

// laptops: the frame is the only flexible row in the panel, so it is sized from the room that is left
const FitFrame = ({ pet, fit }) => {
  const ref = useRef(null);
  const [w, setW] = useState(fit ? 0 : 170);
  useEffect(() => {
    if (!fit || !ref.current) return undefined;
    const size = () => { if (!ref.current) return; const r = ref.current.getBoundingClientRect(); setW(Math.max(70, Math.floor(Math.min((Math.min(r.height, window.innerHeight * 0.32) - 6) / 1.34, r.width - 20)))); };
    const ro = new ResizeObserver(size); ro.observe(ref.current); size();
    return () => ro.disconnect();
  }, [fit]);
  return <div ref={ref} data-testid="country-pet-frame" className={`flex items-center justify-center ${fit ? "flex-1 min-h-0 overflow-hidden" : ""}`}>{w > 0 && <Sticker pet={pet} size={w} />}</div>;
};
// at most two quirks, and only as many as fit whole on one row
const Quirks = ({ traits }) => {
  const list = (traits || []).slice(0, 2), ref = useRef(null), [n, setN] = useState(list.length);
  useLayoutEffect(() => { const el = ref.current; if (el && n > 1 && el.scrollWidth > el.clientWidth + 1) setN(1); }, [n]);
  if (!list.length) return null;
  return <ul ref={ref} data-testid="country-pet-quirks" className="labels tags-one tags-whole shrink-0">{list.slice(0, n).map((t) => <li key={t} className="tag">{t}</li>)}</ul>;
};

const CountryPanel = ({ country, focusId, onClose, onDone, fit }) => {
  const [pets, setPets] = useState(null);
  const [i, setI] = useState(0);
  const [done, setDone] = useState(null);
  const [skipped, setSkipped] = useState(false);
  const next = useRef(null);
  useEffect(() => () => clearTimeout(next.current), []);
  useEffect(() => {
    let alive = true;
    setPets(null); setI(0); setDone(null); setSkipped(false);
    http.get(`/world/country/${country.cc}`, { params: { device_id: deviceId() } }).then((r) => {
      if (!alive) return;
      const list = r.data, k = list.findIndex((p) => p.id === focusId);
      setPets(k > 0 ? [list[k], ...list.slice(0, k), ...list.slice(k + 1)] : list);
    }).catch(() => alive && setPets([]));
    return () => { alive = false; };
  }, [country.cc, focusId]);
  const pet = pets?.[i];
  // the next two pets' photos are fetched while this card is on screen, so the auto-advance never waits on an image
  useEffect(() => { (pets || []).slice(i + 1, i + 3).forEach((p) => { if (p.photo_url) { const im = new Image(); im.decoding = "async"; im.src = thumbSrc(p.photo_url); } }); }, [pets?.length, i]); // eslint-disable-line react-hooks/exhaustive-deps
  const lock = (patch) => setPets((ps) => ps.map((p) => (p.id === pet.id ? { ...p, ...patch } : p)));
  // optimistic: the paws fill and the note shows on the tap itself; the save runs behind it
  const rate = (n) => {
    if (!pet || pet.my_rating || done) return;
    const id = pet.id, before = { my_rating: pet.my_rating, ratings: pet.ratings, avg: pet.avg };
    const patch = (v) => setPets((ps) => ps.map((p) => (p.id === id ? { ...p, ...v } : p)));
    patch({ my_rating: n, ratings: (pet.ratings || 0) + 1 });
    setDone({ id });
    clearTimeout(next.current);
    const timer = setTimeout(() => { setDone(null); setI((x) => x + 1); }, 700);
    next.current = timer;
    // stay on this pet if the save turns out not to count, as long as the card has not moved on yet
    const hold = () => { if (next.current === timer) { clearTimeout(timer); setDone(null); } };
    http.post("/world/rate", { device_id: deviceId(), pet_id: id, paws: n, send_paw: true, from_country: getArea()?.country }).then(({ data }) => {
      patch({ avg: data.avg, ratings: data.ratings });
      if (data.paw === "limit") { hold(); toast("one paw per pet per day"); }
    }).catch((e) => {
      if (e?.response?.status === 409) return;
      hold(); patch(before);
      toast(e?.response?.status === 429 || e?.response?.status === 400 ? errMsg(e) : "couldn't save, try again");
    });
  };
  const skip = () => { if (!pet.my_rating) setSkipped(true); clearTimeout(next.current); next.current = null; setDone(null); setI((x) => x + 1); };
  const mine = pet?.my_rating, sent = done?.id === pet?.id;
  const allRated = pets?.every((p) => p.my_rating);
  return (
    <div data-testid="country-panel" className={`px-5 pt-3 ${fit ? "h-full flex flex-col pb-4" : "pb-6"}`}>
      <div className="shrink-0 flex items-center justify-between gap-2">
        <h2 className="f-display f-hero text-[28px]">pets of {country.name}</h2>
        <button data-testid="country-panel-close" aria-label="close" onClick={onClose} className="min-tap rounded-full flex items-center justify-center hover:bg-[var(--surface-2)]"><X size={20} /></button>
      </div>
      {!pets ? <div className="py-16 flex justify-center"><PawSpinner /></div> : !pets.length ? (
        <div data-testid="country-empty" className="py-10 flex flex-col items-center text-center">
          <SleepingPet size={140} />
          <p className="f-display text-[20px] mt-4">No pets here yet.</p><Link to="/my-pet" className="btn-text mt-3">be the first from {country.name}</Link>
        </div>
      ) : !pet ? (
        <div data-testid="country-all-rated" className="py-10 flex flex-col items-center text-center">
          <SleepingPet size={130} />
          <p className="f-display text-[22px] mt-3">{allRated || !skipped ? `you've rated every pet in ${country.name}` : `that's everyone in ${country.name}`}</p>
          <div data-testid="country-done-actions" className="btn-row btn-level btn-stack flex-wrap mt-4">
            <button data-testid="btn-try-another-country" onClick={() => onDone("globe")} className="btn btn-red"><Peek pet="bunny" />try another country</button>
            <button data-testid="btn-see-leaderboard" onClick={() => onDone("board")} className="btn">see the leaderboard</button>
          </div>
        </div>
      ) : (
        <AnimatePresence mode="wait">
          <motion.div key={pet.id} data-testid="country-pet-card" initial={{ x: 80, opacity: 0, rotate: 3 }} animate={{ x: 0, opacity: 1, rotate: 0 }} exit={{ x: -80, opacity: 0, rotate: -3 }} transition={{ type: "spring", stiffness: 300, damping: 26 }}
            className={`mt-3 rounded-[28px] bg-[var(--surface-2)] p-4 flex flex-col gap-3 ${fit ? "flex-1 min-h-0" : ""}`}>
            <FitFrame pet={pet} fit={fit} />
            <div className="shrink-0 flex items-baseline justify-between gap-3">
              <h3 data-testid="country-pet-name" className="f-display f-hero text-[28px] leading-none min-w-0 truncate">{pet.name}, <span className="text-[var(--text-muted)] font-medium">{pet.age}</span></h3>
              <span data-testid="country-pet-species" className="text-[16px] font-black text-[var(--text-muted)] shrink-0">{pet.species}</span>
            </div>
            {pet.bio && <p data-testid="country-pet-bio" className="shrink-0 text-[16px] leading-snug font-bold line-clamp-2">{pet.bio}</p>}
            <Quirks traits={pet.traits} />
            <div className="shrink-0">
              {mine ? <LockedPaws value={mine} pop={sent} /> : <PawRating onRate={rate} />}
              <p data-testid="country-pet-score" className="text-center f-display italic text-[14px] leading-none mt-1 text-[var(--text-muted)]">
                {sent ? <span data-testid="paw-sent-note" className="inline-flex items-center gap-1">paw sent to {pet.name} <Paw size={13} /></span>
                  : mine ? `you gave ${mine} paw${mine > 1 ? "s" : ""} · ${pet.ratings} rating${pet.ratings === 1 ? "" : "s"} so far` : "tap to rate + send a paw"}
              </p>
            </div>
            <div data-testid="paw-actions" className="flex justify-center shrink-0">
              <button data-testid="btn-skip-pet" onClick={skip} className="btn">next pet</button>
            </div>
          </motion.div>
        </AnimatePresence>
      )}
    </div>
  );
};

const LockedPaws = ({ value, pop }) => (
  <div data-testid="country-pet-locked" role="img" aria-label={`you gave ${value} paws`} className="flex gap-1.5 justify-center">
    {[1, 2, 3, 4, 5].map((n) => <span key={n} data-testid={`locked-paw-${n}`} style={pop && n <= value ? { animationDelay: `${(n - 1) * 50}ms` } : undefined} className={`w-11 h-11 flex items-center justify-center ${n <= value ? `text-[var(--coral-dark)] ${pop ? "paw-pop" : ""}` : "text-[var(--border)]"}`}><Paw size={34} /></span>)}
  </div>
);

const fmt1 = (x) => Number(x).toFixed(1);

// "framing the globe…" paw trail shown while the snapshot renders in the background
const PawTrail = ({ className }) => (
  <div data-testid="country-share-globe-loading" role="status" className={`flex flex-col items-center justify-center gap-2 ${className}`}>
    <div className="flex gap-1.5">{[0, 1, 2, 3].map((k) => <Paw key={k} size={16} className="pawhop text-[var(--coral-ink)]" style={{ animationDelay: `${k * 0.18}s` }} />)}</div>
    <span className="text-[16px] font-black text-[#7A6A63]">framing the globe…</span>
  </div>
);

const SHORT = { "United Kingdom": "UK", "United States of America": "USA", "United States": "USA", "United Arab Emirates": "UAE", "Dem. Rep. Congo": "DR Congo", "Central African Rep.": "CAR" };

// title fits in 2 lines: shrink from 24px down to 70% (16.8px) before ever wrapping a 3rd line
const FitTitle = ({ text, ratio }) => {
  const el = useRef(null);
  const [size, setSize] = useState(24);
  const [pass, setPass] = useState(0);
  useLayoutEffect(() => { setSize(24); }, [text, ratio, pass]);
  // re-fit once the font has loaded and whenever the box width settles
  useEffect(() => {
    let w = 0;
    document.fonts.ready.then(() => setPass((p) => p + 1));
    const ro = new ResizeObserver(([e]) => { if (Math.abs(e.contentRect.width - w) > 1) { w = e.contentRect.width; setPass((p) => p + 1); } });
    ro.observe(el.current);
    return () => ro.disconnect();
  }, []);
  useLayoutEffect(() => {
    const e = el.current;
    if (e && e.scrollHeight > Math.ceil(size * 1.25 * 2) + 1 && size > 24 * 0.7) setSize((x) => Math.max(24 * 0.7, x - 1));
  }, [size, text, ratio, pass]);
  return <p ref={el} data-testid="country-share-title" className="f-display leading-[1.25] mt-2 shrink-0 line-clamp-2" style={{ fontSize: size }}>{text}</p>;
};

const ShareCountry = ({ row, snap, onClose }) => {
  const [ratio, setRatio] = useState("916");
  const node = useRef(null);
  const name = row.name;
  const short = SHORT[name] || name;
  const dl = async () => {
    try {
      await document.fonts.ready; // never capture in a fallback font
      let url;
      try { url = await toPng(node.current, { pixelRatio: 2, cacheBust: true }); } catch { url = await toPng(node.current, { pixelRatio: 2, cacheBust: true, skipFonts: true }); } const a = document.createElement("a"); a.href = url; a.download = `sniffr-${row.cc}-${ratio}.png`; a.click(); ev("card_downloaded", "country"); }
    catch { toast.error("couldn't make the image. try again."); }
  };
  return (
    <Modal open onClose={onClose} title="share cutest country card" testId="country-share-modal" variant="center" className="p-5">
      <BackButton testId="country-share-back" onClick={onClose} className="mb-3" />
      <div className="flex gap-3 justify-center mb-3">{[["916", "9:16"], ["11", "1:1"]].map(([k, l]) => <button key={k} data-testid={`country-share-ratio-${k}`} onClick={() => setRatio(k)} className={`pill min-h-[40px] ${ratio === k ? "pill-on" : ""}`}>{l}</button>)}</div>
      <div className="flex justify-center">
        <div ref={node} data-testid="country-share-card" className={`force-light relative overflow-hidden rounded-[26px] bg-[#FFF8F0] p-5 flex flex-col items-center text-center shrink-0 ${ratio === "916" ? "w-[270px] h-[480px]" : "w-[min(320px,calc(100vw-64px))] aspect-square"}`}>
          <WordmarkText className="text-[26px]" />
          <FitTitle text={`${short} has the cutest pets on sniffr`} ratio={ratio} />
          {snap === undefined ? <PawTrail className={`shrink-0 ${ratio === "916" ? "w-[180px] h-[180px] mt-3" : "w-[110px] h-[110px] mt-1"}`} />
            : snap && <img data-testid="country-share-globe" src={snap} alt={`globe centred on ${name}`} className={`shrink-0 rounded-full ${ratio === "916" ? "w-[180px] h-[180px] mt-3" : "w-[110px] h-[110px] mt-1"} object-cover`} />}
          <div className="flex -space-x-4 mt-2 shrink-0">{(row.top || []).map((p, k) => <Sticker key={p.id} pet={p} size={ratio === "916" ? 86 : 70} rotate={[-8, 4, 10][k]} bounce={false} />)}</div>
          <p className="text-[16px] font-black mt-auto">cutest score {fmt1(row.score)} · made with emergent</p>
        </div>
      </div>
      <div className="flex gap-2 mt-4">
        <button data-testid="btn-country-share-download" onClick={dl} disabled={snap === undefined} className="btn btn-red flex-1 min-w-0">download</button>
        <a data-testid="country-share-emergent-link" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="btn btn-paper shrink-0 !px-3.5 whitespace-nowrap">made with emergent ↗</a>
      </div>
    </Modal>
  );
};

const Leaderboard = ({ data, names, onShare, onPet }) => (
  <section data-testid="cutest-country-leaderboard" className="px-5 py-6">
    {!data ? <div className="py-8 flex justify-center"><PawSpinner /></div> : (
      <>
        {data.pet_of_week && (
          <button type="button" data-testid="pet-of-week" onClick={() => onPet(data.pet_of_week.country, data.pet_of_week.id)} className="mt-5 w-full text-left panel !bg-[var(--butter)] p-5 flex items-center gap-5 cursor-pointer">
            <PetFrame pet={data.pet_of_week} size="md" style={{ "--pf-w": "150px" }} />
            <div className="min-w-0"><div className="kicker">Most-rated pet in the world this week</div><div className="f-display text-[34px] leading-none mt-2 truncate">{data.pet_of_week.name}</div><div className="caption mt-1">{names[data.pet_of_week.country] || data.pet_of_week.country} · {data.pet_of_week.avg != null ? fmt1(data.pet_of_week.avg) : "–"} paws</div></div>
          </button>
        )}
        <p className="kicker mt-8">By average paw rating · min 20 ratings</p>
        <h2 className="t-h3 mt-2">Cutest <em>countries</em></h2>
        <ol className="mt-5">
          {data.countries.map((c, k) => (
            <li key={c.cc} data-testid={`leader-row-${c.cc}`} className="flex items-center gap-4 py-3 border-t border-[var(--rule)]">
              <span className="f-display text-[32px] w-8 text-[var(--paw)]">{k + 1}</span>
              {c.top[0] && <PetFrame pet={c.top[0]} size="sm" style={{ "--pf-w": "56px" }} />}
              <div className="min-w-0 flex-1"><div className="f-display text-[24px] truncate">{regionName(c.cc) || names[c.cc] || c.cc}</div><div className="caption !text-[16px]">{fmt1(c.score)} paws · {c.ratings} ratings</div></div>
              <button data-testid={`leader-share-${c.cc}`} aria-label={`share ${names[c.cc] || c.cc} card`} onClick={() => onShare({ ...c, name: names[c.cc] || c.cc })} className="btn-text"><Share2 size={14} />share</button>
            </li>
          ))}
        </ol>
      </>
    )}
  </section>
);

const useBox = () => {
  const ref = useRef(null);
  const [size, setSize] = useState({ w: 0, h: 0 });
  useEffect(() => {
    const ro = new ResizeObserver(([e]) => setSize({ w: Math.floor(e.contentRect.width), h: Math.floor(e.contentRect.height) }));
    ro.observe(ref.current);
    return () => ro.disconnect();
  }, []);
  return [ref, size];
};

export default function World() {
  const w = useWidth();
  const desk = w >= 1024;
  const globeRef = useRef(null);
  const boardRef = useRef(null);
  const nav = useNavigate();
  const loc = useLocation();
  const [q, setQ] = useSearchParams();
  const [stats, setStats] = useState(null);
  const [board, setBoard] = useState(null);
  const [feats, setFeats] = useState({});
  const [shown, setShown] = useState(null);
  const [snaps, setSnaps] = useState({});
  const [pre, setPre] = useState(null);
  const later = useRef(null);
  useEffect(() => () => clearTimeout(later.current), []);
  const [boxRef, box] = useBox();
  // full country names from the first paint: the map file's names once loaded, the browser's own list before that
  const names = useMemo(() => new Proxy(Object.fromEntries(Object.entries(feats).map(([k, f]) => [k, f.properties.NAME])), { get: (t, k) => t[k] || regionName(k) }), [feats]);
  const [globeUp, setGlobeUp] = useState(false);
  useEffect(() => {
    http.get("/world/countries").then((r) => setStats(r.data)).catch(() => setStats([]));
    http.get("/world/leaderboard").then((r) => setBoard(r.data)).catch(() => setBoard({ countries: [] }));
    fetch("/data/countries-110m.geojson").then((r) => r.json()).then((d) => setFeats(Object.fromEntries(d.features.map((f) => [ccOf(f), f]))));
  }, []);
  const cc = (q.get("country") || "").toUpperCase();
  const focusId = q.get("pet") || null;
  const shareCc = (q.get("share") || "").toUpperCase();
  const share = shareCc && board ? board.countries.find((c) => c.cc === shareCc) : null;
  const open = (params) => setQ(params, { state: { pushed: true } });
  const close = () => (loc.state?.pushed ? nav(-1) : setQ({}, { replace: true }));
  // spin to the country first, then open its panel; a newer click cancels both
  useEffect(() => {
    if (!cc) { setShown(null); return undefined; }
    const f = feats[cc];
    if (!f) return undefined;
    flyTo(globeRef.current, { ...centroid(f), altitude: 1.5 }, 900);
    const t = setTimeout(() => setShown({ cc, name: f.properties.NAME, focusId }), desk && !focusId ? 300 : 900);
    return () => clearTimeout(t);
  }, [cc, focusId, feats]); // eslint-disable-line react-hooks/exhaustive-deps
  const country = shown && shown.cc === cc ? shown : null;
  // pre-render the share snapshot shortly after a country panel opens, so share is usually instant
  useEffect(() => {
    if (!country) return undefined;
    const t = setTimeout(() => setPre(country.cc), 1500);
    return () => clearTimeout(t);
  }, [country?.cc]); // eslint-disable-line react-hooks/exhaustive-deps
  const snapCc = shareCc && snaps[shareCc] === undefined ? shareCc : pre && snaps[pre] === undefined ? pre : null;
  const geoList = Object.values(feats).filter((f) => f.properties.ISO_A3 !== "ATA");
  const pickNow = useRef(null);
  pickNow.current = (f) => open({ country: ccOf(f) });
  const pick = useCallback((f) => pickNow.current(f), []);
  const globeReady = useCallback(() => setGlobeUp(true), []);
  const top10 = useMemo(() => (board?.countries || []).slice(0, 10).map((c) => c.cc), [board]);
  const still = useStillGlobe();
  const onDone = (where) => {
    close();
    if (where === "globe") { if (globeRef.current) globeRef.current.controls().autoRotate = true; }
    else { clearTimeout(later.current); later.current = setTimeout(() => boardRef.current?.scrollIntoView({ behavior: "smooth", block: "start" }), 350); }
  };
  useEffect(() => {
    if (!desk || !country) return undefined;
    const on = (e) => { if (e.key === "Escape" && !document.querySelector('[role="dialog"]')) close(); };
    window.addEventListener("keydown", on);
    return () => window.removeEventListener("keydown", on);
  }); // eslint-disable-line react-hooks/exhaustive-deps
  const openShare = (row) => open({ share: row.cc });
  const panel = country && <CountryPanel key={country.cc} country={country} focusId={country.focusId} onClose={close} onDone={onDone} fit={desk} />;
  const board$ = <Leaderboard data={board} names={names} onShare={openShare} onPet={(c, id) => open({ country: c, pet: id })} />;
  return (
    <Frame app wide={desk}>
      <div data-testid="world-page" className={desk ? "h-full overflow-hidden grid grid-cols-[minmax(0,1fr)_440px] gap-4 px-4 pb-2" : "flex flex-col"}>
        <div className={desk ? "relative min-h-0 h-full" : "flex flex-col"}>
          {desk && <Paddlers w={box.w} h={box.h} />}
          <div className={desk ? "absolute left-3 top-3 z-[6]" : "px-3 pt-4"}><div data-testid="world-title" className="paper-panel inline-block px-5 py-4" style={{ backgroundColor: "var(--paper)" }}><p className="kicker">The world</p><h1 className="t-h2 !text-[36px] md:!text-[56px] mt-2">Explore the <em>world</em></h1><p data-testid="world-subtitle" className="caption mt-2">drag to spin · tap a country · arrow keys + enter</p></div></div>
          {/* pins live inside this box, so they always keep >=24px from the subtitle */}
          <div ref={boxRef} data-testid="world-globe-area" className={`overflow-hidden isolate z-0 ${desk ? "absolute inset-y-0 right-0 left-[15%]" : `relative mt-6 ${still ? "" : "h-[46vh] min-h-[300px]"}`}`}>
            {!still && box.w > 0 && <><Reflection w={box.w} h={box.h} r={(desk ? GLOBE_PART : GLOBE_PART_M) * Math.min(box.w, box.h) / 2} ready={globeUp} /><Rings w={box.w} h={box.h} r={(desk ? GLOBE_PART : GLOBE_PART_M) * Math.min(box.w, box.h) / 2} /><Rings front w={box.w} h={box.h} r={(desk ? GLOBE_PART : GLOBE_PART_M) * Math.min(box.w, box.h) / 2} /></>}
            {!desk && !still && ["corgi", "ginger"].map((n, i) => <img key={n} data-testid={`paddler-${n}`} src={`/art/paddle-${n}.webp`} alt="" aria-hidden="true" draggable="false" className="absolute top-2 h-[44px] w-auto pointer-events-none" style={i ? { right: 8, transform: "scaleX(-1)" } : { left: 8 }} />)}
            {still ? <StillGlobe stats={stats} features={geoList} onPick={pick} names={names} />
              : box.w > 0 && box.h > 0 && <WorldGlobe stats={stats} onPick={pick} selected={country?.cc} globeRef={globeRef} width={box.w} height={box.h} onReady={globeReady} fit={desk ? GLOBE_PART : GLOBE_PART_M} top={top10} />}
            {!((still || globeUp) && stats && Object.keys(feats).length) && <div data-testid="world-globe-loading" className="absolute inset-0 z-[5] flex items-center justify-center"><span className="paper-panel px-5 py-3"><Loading /></span></div>}
          </div>
        </div>
        {desk ? (
          <aside data-testid="world-side-panel" className="paper-panel overflow-hidden min-h-0 mt-4 mb-2"><div className={country ? "h-full overflow-hidden" : "scroll-panel h-full"}>
            <AnimatePresence mode="wait">{country ? <motion.div key={country.cc} className="h-full" initial={{ x: 40, opacity: 0 }} animate={{ x: 0, opacity: 1 }} exit={{ x: 40, opacity: 0 }}>{panel}</motion.div>
              : <motion.div key="board" ref={boardRef} initial={{ opacity: 0 }} animate={{ opacity: 1 }}>{board$}</motion.div>}</AnimatePresence>
          </div></aside>
        ) : (
          <>
            <div ref={boardRef} className="paper-panel mx-3 mt-4 mb-6">{board$}</div>
            <Modal open={!!country} onClose={close} title={country ? `pets of ${country.name}` : ""} testId="country-sheet" variant="sheet">{panel}</Modal>
          </>
        )}
      </div>
      {share && <ShareCountry row={{ ...share, name: names[share.cc] || share.cc }} snap={snaps[share.cc]} onClose={close} />}
      {snapCc && geoList.length > 0 && <SnapGlobe key={snapCc} features={geoList} cc={snapCc} onSnap={(u) => setSnaps((s) => ({ ...s, [snapCc]: u }))} />}
    </Frame>
  );
}
