import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowUpRight, MapPin, Sparkles, Globe2, MessageCircle, Heart, Trees } from "lucide-react";
import { http, imgSrc, EMERGENT_URL, ev } from "../../lib/api";
import { useTheme } from "../../lib/theme";
import { ScoreRing } from "../ScoreRing";
import { WordmarkText } from "../Frame";

const useReveal = () => {
  const ref = useRef(null);
  useEffect(() => {
    const el = ref.current;
    const io = new IntersectionObserver((es) => es.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("in"); io.unobserve(e.target); } }), { rootMargin: "-40px" });
    el?.querySelectorAll(".reveal").forEach((n) => io.observe(n));
    return () => io.disconnect();
  }, []);
  return ref;
};

const Tile = ({ to, title, line, icon, className = "", children, testId, i }) => (
  <Link to={to} data-testid={testId} className={`bento-tile card-paper reveal ${className}`} style={{ transitionDelay: `${i * 70}ms` }}>
    <div className="bento-snip">{children}</div>
    <div className="flex items-start justify-between gap-3 mt-4">
      <div><div className="flex items-center gap-2 text-[17px] font-semibold tracking-[-0.02em]">{icon}{title}</div><p className="text-[14px] text-[var(--text-muted)] mt-1 leading-snug">{line}</p></div>
      <ArrowUpRight size={18} strokeWidth={1.5} className="shrink-0 text-[var(--text-muted)] bento-arrow" />
    </div>
  </Link>
);

const DeckSnip = ({ pets }) => (
  <div className="relative h-[230px] flex items-center justify-center">
    {pets.slice(0, 3).map((p, i) => (
      <div key={p.id} className="bento-card absolute" style={{ rotate: `${(i - 1) * 7}deg`, translate: `${(i - 1) * 70}px ${i === 1 ? -6 : 8}px`, zIndex: i === 1 ? 3 : 1 }}>
        <img src={imgSrc(p.photo_url)} alt="" />
        <span className="bento-card-name">{p.name}</span>
      </div>
    ))}
  </div>
);
const ChatSnip = () => (
  <div className="flex flex-col gap-2 py-2">
    <span className="bento-bubble them">is your dog also scared of the vacuum?</span>
    <span className="bento-bubble me">terrified. thursday at the park?</span>
    <span className="bento-bubble them">it's a date. bring snacks.</span>
  </div>
);
const MapSnip = () => (
  <svg viewBox="0 0 320 150" className="w-full h-[150px] rounded-[14px]" aria-hidden="true">
    <rect width="320" height="150" className="bento-map-bg" /><path d="M0 98C60 80 110 120 170 96S270 70 320 84" className="bento-map-road" strokeWidth="9" fill="none" />
    <path d="M90 0C96 50 70 90 104 150M230 0c-8 40 16 90-6 150" className="bento-map-road" strokeWidth="5" fill="none" />
    <ellipse cx="62" cy="44" rx="38" ry="22" className="bento-map-park" /><ellipse cx="258" cy="120" rx="44" ry="20" className="bento-map-park" />
    {[[62, 40], [255, 116], [168, 92]].map(([x, y], i) => <g key={i} transform={`translate(${x} ${y})`}><circle r="9" fill="#FF8A73" stroke="#fff" strokeWidth="3" /></g>)}
  </svg>
);

export const Bento = () => {
  const ref = useReveal();
  const dark = useTheme() === "dark";
  const [pets, setPets] = useState([]);
  const [score, setScore] = useState(87);
  const [top, setTop] = useState(null);
  useEffect(() => {
    http.get("/park/cast").then((r) => setPets(r.data)).catch(() => {});
    http.get("/compat", { params: { a: "seed01", b: "seed02" } }).then((r) => setScore(r.data.overall)).catch(() => {});
    http.get("/world/leaderboard").then((r) => setTop(r.data.countries?.[0] || null)).catch(() => {});
  }, []);
  const region = (cc) => { try { return new Intl.DisplayNames(["en"], { type: "region" }).of(cc); } catch { return cc; } };
  return (
    <section ref={ref} data-testid="landing-bento" className="mt-16 lg:mt-24">
      <h2 className="reveal text-[28px] lg:text-[40px] font-semibold tracking-[-0.03em] leading-[1.1] max-w-[18ch]">everything your pet needs to make <em>friends</em>.</h2>
      <div className="bento-grid mt-8">
        <Tile i={0} to="/swipe" testId="bento-swipe" className="lg:col-span-7 lg:row-span-2" icon={<MapPin size={18} strokeWidth={1.5} />} title="swipe nearby pets" line="real pets around you, shown by rough distance only."><DeckSnip pets={pets} /></Tile>
        <Tile i={1} to="/inbox" testId="bento-chat" className="lg:col-span-5" icon={<MessageCircle size={18} strokeWidth={1.5} />} title="match & chat" line="when both humans sniff, the chat opens."><ChatSnip /></Tile>
        <Tile i={2} to="/create" testId="bento-report" className="lg:col-span-5" icon={<Sparkles size={18} strokeWidth={1.5} />} title="AI compatibility report" line="zoomies sync, nap styles and one honest red flag.">
          <div className="flex items-center gap-5 py-1"><ScoreRing value={score} size={120} testId="bento-score" /><div className="text-[13px] text-[var(--text-muted)] leading-relaxed">Biscuit × Mochi<br /><span className="text-[var(--text)] font-medium">{score >= 80 ? "dangerously compatible" : score >= 65 ? "great playmates" : "worth a sniff"}</span></div></div>
        </Tile>
        <Tile i={3} to={top ? `/world?country=${top.cc}` : "/world"} testId="bento-world" className="lg:col-span-7" icon={<Globe2 size={18} strokeWidth={1.5} />} title="the world globe" line={top ? `top country right now: ${region(top.cc)}` : "rate pets from every country."}>
          <div className="flex justify-center"><img src={`/world/globe_still_${dark ? "dark" : "light"}.webp`} alt="" loading="lazy" className="bento-globe" /></div>
        </Tile>
        <Tile i={4} to="/swipe" testId="bento-parks" className="lg:col-span-5" icon={<Trees size={18} strokeWidth={1.5} />} title="playdates at real parks" line="pick a nearby park from OpenStreetMap and send a date card."><MapSnip /></Tile>
        <Tile i={5} to="/swipe" testId="bento-india" className="lg:col-span-12" icon={<Heart size={18} strokeWidth={1.5} />} title="india pack" line="indie dogs, pincode search and km distances, switched on automatically in India.">
          <div className="flex flex-wrap gap-2 py-1">{["indie dog", "pincode search", "km distances", "monsoon walks", "chai-time playdates"].map((c) => <span key={c} className="chip">{c}</span>)}</div>
        </Tile>
      </div>
    </section>
  );
};

const STEPS = [["make a profile", "add a photo. we cut it into a sticker and write the bio."], ["swipe & match", "sniff the pets you like. a mutual sniff opens the chat."], ["plan a playdate", "pick a real park nearby and send a date card."]];
export const HowStrip = () => {
  const ref = useReveal();
  return (
    <section ref={ref} id="how-it-works" data-testid="landing-how-it-works" className="mt-16 lg:mt-24">
      <h2 className="reveal text-[28px] lg:text-[40px] font-semibold tracking-[-0.03em]">how it <em>works</em></h2>
      <ol className="mt-6 grid sm:grid-cols-3 border-t border-[var(--hair)]">
        {STEPS.map(([t, d], i) => (
          <li key={t} data-testid={`how-card-${i + 1}`} className="reveal py-6 sm:pr-8 sm:[&:not(:first-child)]:pl-8 sm:[&:not(:first-child)]:border-l border-[var(--hair)] border-b sm:border-b-0" style={{ transitionDelay: `${i * 80}ms` }}>
            <span className="text-[13px] font-medium text-[var(--text-muted)] tabular-nums">0{i + 1}</span>
            <div className="text-[20px] font-semibold tracking-[-0.02em] mt-2">{t}</div>
            <p className="text-[14px] text-[var(--text-muted)] mt-1.5">{d}</p>
          </li>
        ))}
      </ol>
    </section>
  );
};

export const MiniFooter = () => (
  <footer data-testid="landing-footer" className="mt-16 lg:mt-24 py-8 border-t border-[var(--hair)] flex flex-col sm:flex-row gap-4 sm:items-center justify-between text-[14px]">
    <WordmarkText className="text-[28px]" />
    <nav aria-label="footer" className="flex flex-wrap gap-x-6 gap-y-1 text-[var(--text-muted)]">
      {[["/swipe", "near you"], ["/world", "world"], ["/inbox", "matches"], ["/create", "make a profile"]].map(([to, l]) => (
        <Link key={to} to={to} data-testid={`landing-footer-${l.replace(/ /g, "-")}`} className="min-h-[40px] inline-flex items-center hover:text-[var(--text)]">{l}</Link>
      ))}
      <a href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} data-testid="landing-footer-emergent" className="min-h-[40px] inline-flex items-center hover:text-[var(--text)]">made with emergent ↗</a>
    </nav>
  </footer>
);

const PETALS = Array.from({ length: 16 }, (_, i) => ({ l: (i * 61) % 100, t: (i * 37) % 90, d: -(i * 1.7), s: 6 + (i % 4) * 2, dur: 14 + (i % 5) * 3 }));
const FLIES = Array.from({ length: 18 }, (_, i) => ({ l: (i * 53) % 100, t: 8 + ((i * 29) % 84), d: -(i * 0.9) }));
// landing-only backdrop below the meadow: sunset afterglow (light) / starry indigo night (dark)
export const BelowDeco = () => (
  <div className="below-deco" aria-hidden="true" data-testid="landing-below-deco">
    <div className="below-glow" />
    <span className="below-orb o1" /><span className="below-orb o2" /><span className="below-orb o3" /><span className="below-orb o4" />
    <div className="below-rays" />
    <div className="below-day">{PETALS.map((p, i) => <i key={i} className="below-petal" style={{ left: `${p.l}%`, top: `${p.t}%`, width: p.s, height: p.s * 0.6, animationDelay: `${p.d}s`, animationDuration: `${p.dur}s` }} />)}</div>
    <div className="below-night">{FLIES.map((p, i) => <i key={i} className="firefly" style={{ left: `${p.l}%`, top: `${p.t}%`, animationDelay: `${p.d}s` }} />)}</div>
    <img src="/meadow/m_fore.webp" alt="" className="below-flowers" loading="lazy" />
  </div>
);
