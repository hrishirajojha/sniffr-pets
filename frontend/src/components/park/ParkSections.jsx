import { useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { MapPin, Camera, Heart as HeartIcon, CalendarHeart, ArrowRight, Star } from "lucide-react";
import { http, deviceId, packParam, EMERGENT_URL, ev } from "../../lib/api";
import { useArea, getFilters } from "../../lib/theme";
import { Sticker } from "../Sticker";
import { Paw } from "../Doodles";
import { PawSpinner } from "../PetBits";
import { LocationCard } from "../Location";
import { Square } from "../ShareCard";
import { WordmarkText } from "../Frame";

const H2 = ({ children, id }) => <h2 id={id} className="f-display f-hero text-[28px] lg:text-[42px] leading-none">{children}</h2>;
const useInView = (ref) => {
  const [v, setV] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([e]) => { if (e.isIntersecting) { setV(true); io.disconnect(); } }, { rootMargin: "200px" });
    if (ref.current) io.observe(ref.current);
    return () => io.disconnect();
  }, [ref]);
  return v;
};

export const NearRow = () => {
  const area = useArea();
  const [pets, setPets] = useState(null);
  const [ask, setAsk] = useState(false);
  useEffect(() => {
    if (!area) return undefined;
    let ok = true; setPets(null);
    http.get("/deck", { params: { device_id: deviceId(), lat: area.lat, lon: area.lon, radius: getFilters().radius, limit: 12, ...packParam() } })
      .then((r) => ok && setPets(r.data)).catch(() => ok && setPets([]));
    return () => { ok = false; };
  }, [area]);
  return (
    <section data-testid="landing-near-you" className="mt-12 lg:mt-20">
      <div className="flex items-end justify-between gap-3">
        <div><H2>pets near you</H2>{area && <p className="text-[13px] font-bold text-[var(--text-muted)] mt-1.5">around {area.area}</p>}</div>
        <Link to="/swipe" data-testid="near-row-see-all" className="min-h-[44px] inline-flex items-center gap-1 text-[14px] font-black text-[var(--coral-ink)]">see all<ArrowRight size={16} /></Link>
      </div>
      {!area ? (
        <div data-testid="near-row-need-location" className="card-paper mt-4 p-5 lg:p-7 flex flex-col sm:flex-row items-start sm:items-center gap-4">
          <span className="w-14 h-14 rounded-full bg-[var(--mint)] flex items-center justify-center shrink-0"><MapPin size={24} /></span>
          <div className="flex-1"><div className="f-display text-[20px]">who's sniffing around your block?</div>
            <p className="text-[13.5px] font-bold text-[var(--text-muted)] mt-1">we only keep a rough ~1 km area, never your exact spot.</p></div>
          <button data-testid="near-row-use-location" onClick={() => setAsk(true)} className="btn btn-red"><MapPin size={18} />use my location</button>
        </div>
      ) : pets === null ? <div className="py-10 flex justify-center"><PawSpinner label="finding pets" /></div>
        : !pets.length ? <p data-testid="near-row-empty" className="mt-4 text-[14px] font-bold text-[var(--text-muted)]">no new pets nearby right now. widen your distance on the swipe page.</p>
          : (
            <div data-testid="near-row-list" className="mt-4 -mx-5 md:-mx-12 px-5 md:px-12 flex gap-3 lg:gap-4 overflow-x-auto hide-scroll snap-x pb-3">
              {pets.map((p, i) => (
                <Link key={p.id} to={`/pet/${p.id}`} data-testid={`near-row-pet-${p.id}`} className="card-paper snap-start shrink-0 w-[150px] lg:w-[180px] p-3 flex flex-col items-center hover:-translate-y-1 transition-transform">
                  <Sticker pet={p} size={110} rotate={i % 2 ? 4 : -4} bounce={false} />
                  <div className="text-[15px] font-black mt-1 truncate max-w-full">{p.name}</div>
                  <span data-testid="near-row-distance" className="mt-1 text-[11.5px] font-black rounded-full px-2.5 py-0.5 bg-[var(--surface-2)] text-[var(--text-muted)] truncate max-w-full">{p.near || "in your city"}</span>
                </Link>
              ))}
            </div>
          )}
      <LocationCard open={ask} onDone={() => setAsk(false)} onClose={() => setAsk(false)} />
    </section>
  );
};

const HOW = [
  ["make a profile", "upload a photo. we cut your pet into a sticker and write their bio.", "var(--peach)", "how-a"],
  ["swipe & match", "sniff, pass or send a super treat. when both humans sniff, it's a match.", "var(--butter)", "how-b"],
  ["plan a playdate", "pick a real park nearby and send a date card. snacks optional.", "var(--mint)", "how-c"],
];
const HowArt = ({ k }) => (
  <div className="relative h-[86px] flex items-center justify-center" aria-hidden="true">
    {k === "how-a" && <><Camera size={30} className="how-cam text-[var(--text-muted)]" /><span className="how-peel absolute w-14 h-14 rounded-[46%_54%_52%_48%] bg-[var(--surface)] border-4 border-white shadow-soft flex items-center justify-center"><Paw size={26} /></span></>}
    {k === "how-b" && <><span className="absolute w-12 h-16 rounded-2xl bg-[var(--surface-2)] -rotate-6" /><span className="how-swipe absolute w-12 h-16 rounded-2xl bg-[var(--surface)] shadow-soft flex items-center justify-center"><Paw size={22} /></span><HeartIcon size={20} className="how-heart absolute right-[30%] top-1 text-[var(--coral-ink)]" /></>}
    {k === "how-c" && <><CalendarHeart size={30} className="text-[var(--text-muted)]" /><span className="absolute bottom-2 flex gap-2">{[0, 1, 2, 3].map((i) => <span key={i} className="paw-step" style={{ animationDelay: `${i * 0.25}s` }}><Paw size={14} /></span>)}</span></>}
  </div>
);
export const HowSniffr = () => (
  <section id="how-it-works" data-testid="landing-how-it-works" className="mt-14 lg:mt-24">
    <H2>how sniffr works</H2>
    <div className="grid sm:grid-cols-3 gap-3 lg:gap-6 mt-4 lg:mt-6">
      {HOW.map(([t, d, c, k], i) => (
        <div key={t} data-testid={`how-card-${i + 1}`} className="card-paper p-5 lg:p-7 lg:hover:-rotate-1 transition-transform">
          <div className="rounded-[22px]" style={{ background: c }}><HowArt k={k} /></div>
          <div className="flex items-center gap-2 mt-3"><span className="w-7 h-7 rounded-full bg-[var(--surface-2)] flex items-center justify-center f-display text-[15px]">{i + 1}</span><div className="f-display text-[20px] leading-tight">{t}</div></div>
          <p className="text-[13.5px] text-[var(--text-muted)] mt-1.5 leading-snug">{d}</p>
        </div>
      ))}
    </div>
  </section>
);

const FIX = { France: "FR", Norway: "NO", Kosovo: "XK" };
const ccOf = (f) => (f.properties.ISO_A2 !== "-99" ? f.properties.ISO_A2 : FIX[f.properties.ADMIN] || f.properties.ISO_A3);
const ring = (r) => "M" + r.map(([lo, la]) => `${(lo + 180).toFixed(1)} ${(90 - la).toFixed(1)}`).join("L") + "Z";
const featPath = (f) => { const g = f.geometry; if (!g) return ""; const polys = g.type === "Polygon" ? [g.coordinates] : g.type === "MultiPolygon" ? g.coordinates : []; return polys.map((p) => p.map(ring).join("")).join(""); };
const MiniGlobe = ({ geo, cc }) => {
  const { land, top } = useMemo(() => {
    if (!geo) return { land: "", top: "" };
    const hit = (f) => ccOf(f) === cc;
    return { land: geo.features.filter((f) => !hit(f)).map(featPath).join(""), top: geo.features.filter(hit).map(featPath).join("") };
  }, [geo, cc]);
  return (
    <svg data-testid="world-peek-globe" viewBox="0 0 180 180" className="w-[150px] h-[150px] lg:w-[210px] lg:h-[210px] shrink-0" aria-hidden="true">
      <defs><clipPath id="mg-clip"><circle cx="90" cy="90" r="88" /></clipPath>
        <radialGradient id="mg-shade" cx="35%" cy="30%" r="75%"><stop offset="0" stopColor="#fff" stopOpacity=".35" /><stop offset=".6" stopColor="#fff" stopOpacity="0" /><stop offset="1" stopColor="#000" stopOpacity=".28" /></radialGradient></defs>
      <circle cx="90" cy="90" r="88" className="mg-ocean" />
      <g clipPath="url(#mg-clip)"><g className="mg-spin">
        {[0, 360].map((dx) => <g key={dx} transform={`translate(${dx} 0)`}><path d={land} className="mg-land" /><path d={top} className="mg-top" /></g>)}
      </g></g>
      <circle cx="90" cy="90" r="88" fill="url(#mg-shade)" /><circle cx="90" cy="90" r="88" fill="none" stroke="#fff" strokeWidth="3" />
    </svg>
  );
};
const regionName = (cc) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(cc); } catch { return cc; } };

export const WorldPeek = () => {
  const ref = useRef(null);
  const seen = useInView(ref);
  const [geo, setGeo] = useState(null);
  const [lb, setLb] = useState(null);
  useEffect(() => {
    if (!seen) return;
    fetch("/data/countries-110m.geojson").then((r) => r.json()).then(setGeo).catch(() => {});
    http.get("/world/leaderboard").then((r) => setLb(r.data)).catch(() => setLb({ countries: [] }));
  }, [seen]);
  const c = lb?.countries?.[0];
  return (
    <section ref={ref} data-testid="landing-world-peek" className="mt-14 lg:mt-24">
      <H2>the world's cutest pets</H2>
      <Link to={c ? `/world?country=${c.cc}` : "/world"} data-testid="world-peek-link" className="card-paper mt-4 lg:mt-6 p-5 lg:p-8 flex flex-col sm:flex-row items-center gap-5 lg:gap-10 hover:-translate-y-1 transition-transform">
        <MiniGlobe geo={geo} cc={c?.cc} />
        <div className="flex-1 min-w-0 w-full">
          {!lb ? <PawSpinner label="spinning the globe" /> : !c ? <p className="text-[14px] font-bold text-[var(--text-muted)]">rate pets from around the world and crown a country.</p> : (
            <>
              <div className="text-[12px] font-black text-[var(--text-muted)]">top country right now</div>
              <div data-testid="world-peek-country" className="f-display text-[26px] lg:text-[34px] leading-tight mt-0.5 flex items-center gap-2 flex-wrap">{regionName(c.cc)}
                <span className="inline-flex items-center gap-1 text-[15px] font-black rounded-full bg-[var(--butter)] text-[var(--text-on-accent)] px-2.5 py-0.5"><Star size={14} fill="currentColor" />{c.score}</span></div>
              <div className="flex gap-3 lg:gap-5 mt-3">
                {(c.top || []).map((p, i) => (
                  <div key={p.id} data-testid={`world-peek-pet-${p.id}`} className="flex flex-col items-center min-w-0">
                    <Sticker pet={p} size={72} rotate={i % 2 ? 5 : -5} bounce={false} />
                    <span className="text-[12.5px] font-black truncate max-w-[84px]">{p.name}</span>
                  </div>
                ))}
              </div>
            </>
          )}
          <span className="mt-3 inline-flex items-center gap-1 text-[14px] font-black text-[var(--coral-ink)]">explore the globe<ArrowRight size={16} /></span>
        </div>
      </Link>
    </section>
  );
};

const SAMPLE = { verdict: "dangerously compatible. hide the sofa cushions.", red_flag: "will fight over the sunny spot" };
export const ShareExample = () => {
  const ref = useRef(null);
  const seen = useInView(ref);
  const [pair, setPair] = useState(null);
  useEffect(() => {
    if (!seen) return;
    Promise.all([http.get("/pets/seed01"), http.get("/pets/seed02"), http.get("/compat", { params: { a: "seed01", b: "seed02" } })])
      .then(([a, b, c]) => setPair({ me: a.data, pet: b.data, rep: { ...SAMPLE, overall: c.data.overall } })).catch(() => {});
  }, [seen]);
  return (
    <section ref={ref} data-testid="landing-share-example" className="mt-14 lg:mt-24 grid lg:grid-cols-[1fr_auto] gap-8 lg:gap-16 items-center">
      <div>
        <H2>every match gets a report worth posting</H2>
        <p className="text-[14px] lg:text-[16px] font-bold text-[var(--text-muted)] mt-3 max-w-[460px]">zoomies sync, nap compatibility and one honest red flag, as a card made for your story.</p>
        <div className="flex flex-wrap items-center gap-3 mt-5">
          <Link to="/create" data-testid="share-example-cta" className="btn btn-red">get your pet's report</Link>
          <a data-testid="share-example-emergent" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")}
            className="min-h-[44px] inline-flex items-center text-[13px] font-black text-[var(--text-muted)] underline underline-offset-4 hover:text-[var(--coral-ink)]">made with emergent ↗</a>
        </div>
      </div>
      <div className="flex justify-center lg:pr-6">
        <div className="share-tilt">
          <div data-testid="share-example-card" className="force-light rounded-[26px] overflow-hidden shadow-soft border-4 border-white origin-top-left scale-[.8] sm:scale-100 w-[400px] h-[400px] -mb-[80px] -mr-[80px] sm:m-0">
            {pair ? <Square {...pair} /> : <div className="w-[400px] h-[400px] bg-[#FFF8F0] flex items-center justify-center"><PawSpinner /></div>}
          </div>
          <span className="share-example-tag f-marker">example</span>
        </div>
      </div>
    </section>
  );
};

export const PageFooter = () => (
  <footer data-testid="landing-footer" className="mt-16 lg:mt-24 pt-8 pb-6 border-t-2 border-dashed border-[var(--border)] flex flex-col sm:flex-row gap-5 sm:items-center justify-between">
    <div><WordmarkText className="text-[34px]" /><p className="text-[13px] font-bold text-[var(--text-muted)] mt-1">the cutest corner of the internet.</p></div>
    <nav aria-label="footer" className="flex flex-wrap gap-x-5 gap-y-1 text-[14px] font-extrabold">
      {[["/swipe", "near you"], ["/world", "world"], ["/inbox", "matches"], ["/create", "make a profile"]].map(([to, l]) => (
        <Link key={to} to={to} data-testid={`landing-footer-${l.replace(/ /g, "-")}`} className="min-h-[40px] inline-flex items-center hover:text-[var(--coral-ink)]">{l}</Link>
      ))}
      <a href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} data-testid="landing-footer-emergent" className="min-h-[40px] inline-flex items-center text-[var(--text-muted)] hover:text-[var(--coral-ink)]">made with emergent ↗</a>
    </nav>
  </footer>
);
