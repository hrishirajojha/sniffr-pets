import { useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { WordmarkText } from "../Frame";
import { Paw } from "../Doodles";
import { EMERGENT_URL, ev } from "../../lib/api";
import { createPlay } from "./sim";
import { useNearCount } from "./useNearCount";

const bus = new EventTarget();
const O = (n) => `/play/${n}.webp`;
const OBJS = [
  { k: "ball", size: 74, pos: [11, 25], mpos: [17, 15], rot: -8, card: "near" },
  { k: "frisbee", size: 114, pos: [86, 22], mpos: [82, 15], rot: 14, card: "world" },
  { k: "leash", size: 126, pos: [73, 66], mpos: [80, 44], rot: -12, card: "create" },
  { k: "bowl", size: 104, pos: [92, 48], mpos: [20, 43], rot: 0 },
  { k: "rope", size: 128, pos: [46, 76], rot: 8, desk: true },
  { k: "bone", size: 96, pos: [12, 52], rot: -28, desk: true },
];

export const ModePill = ({ className = "" }) => {
  const [m, setM] = useState("play");
  useEffect(() => { const on = (e) => setM(e.detail); bus.addEventListener("state", on); return () => bus.removeEventListener("state", on); }, []);
  const set = (v) => bus.dispatchEvent(new CustomEvent("set", { detail: v }));
  return (
    <div role="group" aria-label="playground mode" data-testid="pg-mode-pill" className={`pg-pill ${className}`}>
      {["play", "sniff"].map((v) => <button key={v} type="button" data-testid={`pg-mode-${v}`} aria-pressed={m === v} onClick={() => set(v)} className={m === v ? "on" : ""}>{v}</button>)}
    </div>
  );
};

const Grass = () => (<><div className="pg-grass pg-day" style={{ backgroundImage: "url(/play/grass_day.webp)" }} /><div className="pg-grass pg-night" style={{ backgroundImage: "url(/play/grass_night.webp)" }} /><div className="pg-stripes" /></>);
const Mark = ({ clone }) => <div className={`pg-wm ${clone ? "" : "pg-in pg-d1"}`}><WordmarkText className="pg-wm-text" /></div>;

const Card = ({ kind, near, right }) => {
  const cls = `pg-card ${right ? "r" : ""}`;
  if (kind === "near") return (
    <span className={cls} data-testid="pg-card-near"><span className="pg-card-k">near you</span>
      <span key={near ? "n" : "f"} className="pg-card-t pg-swap" data-testid="pg-near-count">{near ? `${near} pets near you` : "pets nearby"}</span>
      <span className="pg-card-s">{near ? "within 3 km · tap to say hi" : "see who's around · tap to explore"}</span></span>);
  if (kind === "world") return <span className={cls} data-testid="pg-card-world"><span className="pg-card-k">world</span><span className="pg-card-t">explore pets on the globe</span></span>;
  return <span className={cls} data-testid="pg-card-create"><span className="pg-card-k">name tag</span><span className="pg-card-t">make your pet's profile</span></span>;
};
const TO = { near: "/swipe", world: "/world", create: "/create" };

const Objects = ({ list, mobile, near, refs, clone }) => list.map((o, i) => {
  const [l, t] = mobile ? o.mpos : o.pos;
  const st = { left: `${l}%`, top: `${t}%`, width: o.size * (mobile ? 0.66 : 1), height: o.size * (mobile ? 0.66 : 1), marginLeft: -(o.size * (mobile ? 0.66 : 1)) / 2, marginTop: -(o.size * (mobile ? 0.66 : 1)) / 2 };
  const inner = (<><img src={O(`o_${o.k}`)} alt="" draggable="false" style={{ transform: `rotate(${o.rot}deg)` }} />{o.k === "leash" && <span className="pg-tag" style={{ transform: `rotate(${o.rot}deg)` }}>sniffr</span>}{!clone && o.card && <Card kind={o.card} near={near} right={mobile && l > 60} />}</>);
  const ref = (el) => { refs.current[i] = el; };
  if (!clone && o.card) return <Link key={o.k} ref={ref} to={TO[o.card]} data-testid={`pg-obj-${o.k}`} className="pg-obj is-link" style={st} onClick={() => ev(`pg_card_${o.card}`)}>{inner}</Link>;
  return <div key={o.k} ref={ref} data-testid={clone ? undefined : `pg-obj-${o.k}`} className="pg-obj" style={st}>{inner}</div>;
});

const Kbd = ({ k, children }) => <li><span className="pg-kbd">{k}</span>{children}</li>;
const Hints = () => (
  <ul className="pg-hints pg-in pg-d4" data-testid="pg-hints" data-pg-ui>
    <Kbd k="Click">the dog pounces</Kbd>
    <li><span className="pg-kbd">Del</span><span className="pg-kbd">⌫</span>clean the lawn</li>
    <Kbd k="S">sniff lens</Kbd>
    <li><span className="pg-kbd">+</span><span className="pg-kbd">−</span>bigger / smaller lens</li>
  </ul>
);

export const Playground = () => {
  const nav = useNavigate();
  const root = useRef(null), area = useRef(null), copy = useRef(null), hints = useRef(null), bubbleEl = useRef(null);
  const cv = { prints: useRef(null), dog: useRef(null), cat: useRef(null), lens: useRef(null), lp: useRef(null), ld: useRef(null), lc: useRef(null), wa: useRef(null), wb: useRef(null) };
  const objRefs = useRef([]), cloneRefs = useRef([]);
  const mobile = useMemo(() => window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768, []);
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const list = useMemo(() => OBJS.filter((o) => !(mobile && o.desk)), [mobile]);
  const near = useNearCount();
  const [bubble, setBubble] = useState(false);

  useEffect(() => {
    const timers = [];
    const api = createPlay(root.current, {
      prints: cv.prints.current, dog: cv.dog.current, cat: cv.cat.current, area: area.current, lens: cv.lens.current,
      lensPrints: cv.lp.current, lensDog: cv.ld.current, lensCat: cv.lc.current, lensWorlds: [cv.wa.current, cv.wb.current],
      get bubble() { return bubbleEl.current; },
      avoid: () => [copy.current, hints.current],
      objs: () => objRefs.current.map((el, i) => ({ el, clones: [cloneRefs.current[i]] })).filter((o) => o.el),
    }, {
      onMode: (m) => bus.dispatchEvent(new CustomEvent("state", { detail: m })),
      onArriveBoop: () => { if (localStorage.getItem("sniffr_catch_seen")) return; localStorage.setItem("sniffr_catch_seen", "1"); setBubble(true); timers.push(setTimeout(() => setBubble(false), 3000)); },
    });
    const onSet = (e) => api.setMode(e.detail);
    bus.addEventListener("set", onSet);
    return () => { api.destroy(); bus.removeEventListener("set", onSet); timers.forEach(clearTimeout); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const down = () => document.getElementById("landing-near-you-anchor")?.scrollIntoView({ behavior: "smooth" });
  return (
    <section ref={root} data-testid="pg-hero" className="pg" data-reduced={reduced ? "true" : "false"} data-mobile={mobile ? "true" : "false"} aria-label="sniffr playground">
      <div className="pg-bg pg-in" aria-hidden="true"><Grass /><div className="pg-breeze" /><div className="pg-vignette" /><div className="pg-scrim-c" /><div className="pg-scrim-bl" /><div className="pg-scrim-top" /></div>
      <div ref={area} className="pg-area" data-testid="pg-play-area" aria-hidden="true" />
      <canvas ref={cv.prints} className="pg-cv z-[2]" aria-hidden="true" data-testid="pg-prints-canvas" />
      <h1 className="pg-h1" data-testid="pg-wordmark"><span className="sr-only">sniffr</span><span aria-hidden="true"><Mark /></span></h1>
      <div className="pg-objs pg-in pg-d2">{<Objects list={list} mobile={mobile} near={near} refs={objRefs} />}</div>
      <canvas ref={cv.dog} className="pg-cv z-[5]" aria-hidden="true" data-testid="pg-dog-canvas" />
      <div className="pg-ui">
        {mobile && <ModePill className="pg-pill-m pg-in pg-d3" />}
        <div ref={copy} className="pg-copy pg-in pg-d3" data-testid="pg-copy">
          <h2 className="pg-headline" data-testid="pg-headline">the happiest corner of the internet</h2>
          <p className="pg-sub">swipe, match and plan playdates for your pet.</p>
          <div className="pg-ctas">
            <button type="button" data-testid="pg-cta-create" onClick={() => nav("/create")} className="pg-btn pg-btn-coral">make my pet's profile</button>
            <button type="button" data-testid="pg-cta-near" onClick={() => nav("/swipe")} className="pg-btn pg-btn-glass">find pets near me</button>
          </div>
          {mobile && <p className="pg-mhint" data-testid="pg-mobile-hint">drag the cat to play</p>}
        </div>
        {!mobile && <div ref={hints}><Hints /></div>}
        <button type="button" data-testid="pg-scroll-cue" aria-label="scroll down to the rest of the page" className="pg-cue pg-in pg-d4" onClick={down}><Paw size={22} /><span aria-hidden="true">↓</span></button>
        <a data-testid="pg-emergent-link" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="pg-emergent pg-in pg-d4">made with emergent ↗</a>
      </div>
      <canvas ref={cv.cat} className="pg-cv z-[8]" aria-hidden="true" data-testid="pg-cat-canvas" />
      <div ref={cv.lens} className="pg-lens" data-testid="pg-lens" aria-hidden="true" style={{ display: "none" }}>
        <div ref={cv.wa} className="pg-lens-world"><Grass /></div>
        <canvas ref={cv.lp} className="pg-lens-cv" />
        <div ref={cv.wb} className="pg-lens-world"><Mark clone /><div className="pg-objs"><Objects list={list} mobile={mobile} near={near} refs={cloneRefs} clone /></div></div>
        <canvas ref={cv.ld} className="pg-lens-cv" /><canvas ref={cv.lc} className="pg-lens-cv" />
        <span className="pg-lens-paw"><Paw size={14} /></span>
      </div>
      {bubble && <div ref={bubbleEl} className="pg-bubble-at" aria-hidden="true"><span className="pg-bubble" data-testid="pg-catch-bubble">catch me if you can</span></div>}
    </section>
  );
};
