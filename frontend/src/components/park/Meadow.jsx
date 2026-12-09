import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { WordmarkText } from "../Frame";
import { Paw } from "../Doodles";
import { EMERGENT_URL, ev } from "../../lib/api";

const M = (n) => `/meadow/${n}.webp`;
const GLOWS = [[6, 9, 34], [15, 18, 22], [24, 6, 28], [33, 14, 18], [41, 4, 24], [58, 12, 20], [66, 5, 30], [74, 16, 22], [83, 7, 26], [92, 13, 20], [97, 4, 28], [50, 20, 16]];
const useReduced = () => {
  const q = "(prefers-reduced-motion: reduce)";
  const [r, setR] = useState(() => window.matchMedia?.(q).matches || false);
  useEffect(() => { const m = window.matchMedia?.(q); const on = () => setR(m.matches); m?.addEventListener?.("change", on); return () => m?.removeEventListener?.("change", on); }, []);
  return r;
};

// canvas particles: ambient petals/seeds, cursor trail, dandelion bursts
const useParticles = (canvas, root, reduced, mobile) => {
  const api = useRef({ trail: () => {}, burst: () => {} });
  useEffect(() => {
    if (reduced) return undefined;
    const cv = canvas.current, ctx = cv.getContext("2d"), el = root.current;
    const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
    let W = 0, H = 0, raf = 0, seen = true, last = performance.now();
    const ps = [];
    const dark = () => document.documentElement.dataset.theme === "dark";
    const size = () => { W = el.clientWidth; H = el.clientHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`; ctx.setTransform(dpr, 0, 0, dpr, 0, 0); };
    const add = (o) => { if (ps.length < 220) ps.push({ r: Math.random() * 6.28, vr: (Math.random() - 0.5) * 2, life: 0, ...o }); };
    const ambient = () => { const seed = Math.random() < 0.4; add({ kind: dark() ? "fly" : seed ? "seed" : "petal", x: -20, y: H * (0.15 + Math.random() * 0.6), vx: 18 + Math.random() * 26, vy: (Math.random() - 0.5) * 8, max: 30 }); };
    for (let i = 0; i < (mobile ? 2 : 5); i++) { ambient(); ps[ps.length - 1].x = Math.random() * 1200; }
    api.current.trail = (x, y) => add({ kind: dark() ? "fly" : "petal", x, y, vx: (Math.random() - 0.5) * 30, vy: 10 + Math.random() * 20, max: 2.4, s: 0.7 });
    api.current.burst = (x, y) => { for (let i = 0; i < 18; i++) { const a = (i / 18) * 6.28; add({ kind: "seed", x, y, vx: Math.cos(a) * (40 + Math.random() * 50), vy: Math.sin(a) * (30 + Math.random() * 40) - 10, max: 7, drag: true }); } };
    const draw = (p, t) => {
      const fade = Math.min(1, p.life * 3, (p.max - p.life) / 0.8);
      ctx.save(); ctx.globalAlpha = Math.max(0, fade); ctx.translate(p.x, p.y); ctx.rotate(p.r);
      if (p.kind === "petal") { ctx.fillStyle = "#FFB7CF"; ctx.beginPath(); ctx.ellipse(0, 0, 5 * (p.s || 1), 2.6 * (p.s || 1), 0, 0, 6.28); ctx.fill(); }
      else if (p.kind === "seed") { ctx.strokeStyle = "rgba(255,255,255,.9)"; ctx.lineWidth = 1; ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, 8); ctx.stroke(); for (let k = 0; k < 6; k++) { ctx.rotate(1.05); ctx.beginPath(); ctx.moveTo(0, 0); ctx.lineTo(0, -5); ctx.stroke(); } }
      else { const g = 0.6 + 0.4 * Math.sin(t / 300 + p.r * 5); ctx.globalAlpha *= g; ctx.fillStyle = "#FFE680"; ctx.shadowColor = "#FFE27A"; ctx.shadowBlur = 10; ctx.beginPath(); ctx.arc(0, 0, 2.4, 0, 6.28); ctx.fill(); }
      ctx.restore();
    };
    let next = 0;
    const step = (t) => {
      const dt = Math.min(0.05, (t - last) / 1000); last = t;
      ctx.clearRect(0, 0, W, H);
      if (t > next) { ambient(); next = t + (mobile ? 5200 : 2200); }
      for (let i = ps.length - 1; i >= 0; i--) {
        const p = ps[i]; p.life += dt;
        if (p.drag) { p.vx *= 1 - dt * 0.8; p.vy = p.vy * (1 - dt * 0.8) + 6 * dt; }
        p.x += p.vx * dt + Math.sin(t / 900 + p.r) * 0.3; p.y += p.vy * dt; p.r += p.vr * dt;
        if (p.life > p.max || p.x > W + 40) ps.splice(i, 1); else draw(p, t);
      }
      raf = requestAnimationFrame(step);
    };
    const apply = () => { const on = seen && !document.hidden; if (on && !raf) { last = performance.now(); raf = requestAnimationFrame(step); } if (!on && raf) { cancelAnimationFrame(raf); raf = 0; } el.dataset.paused = on ? "false" : "true"; };
    size(); apply();
    const ro = new ResizeObserver(size); ro.observe(el);
    const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; apply(); }, { threshold: 0.02 });
    io.observe(el); document.addEventListener("visibilitychange", apply);
    return () => { cancelAnimationFrame(raf); raf = 0; ro.disconnect(); io.disconnect(); document.removeEventListener("visibilitychange", apply); };
  }, [canvas, root, reduced, mobile]);
  return api;
};

const Butterfly = () => (
  <svg viewBox="0 0 40 30" className="m-bfly-svg" aria-hidden="true"><g className="m-wing l"><path d="M20 15C14 2 2 2 4 12c1 6 9 6 16 3z" fill="#C9A7FF" /><path d="M20 16c-7 2-12 8-8 12 4 2 7-4 8-12z" fill="#FFB7CF" /></g>
    <g className="m-wing r"><path d="M20 15c6-13 18-13 16-3-1 6-9 6-16 3z" fill="#C9A7FF" /><path d="M20 16c7 2 12 8 8 12-4 2-7-4-8-12z" fill="#FFB7CF" /></g><rect x="19" y="9" width="2" height="14" rx="1" fill="#5B3A6E" /></svg>
);
const Bird = () => (
  <svg viewBox="0 0 40 30" className="m-bird-svg" aria-hidden="true"><path d="M8 18c4-8 16-9 22-3l6-2-4 5c-2 6-14 9-24 0z" fill="#7FA8D9" /><circle cx="29" cy="14" r="1.4" fill="#2A1F2E" /><path d="M36 13l4 1-4 1z" fill="#F2B45E" />
    <path className="m-bird-wing" d="M16 15c2-8 8-11 12-9-2 5-6 8-12 9z" fill="#A9C7EC" /></svg>
);

export const Meadow = () => {
  const nav = useNavigate();
  const root = useRef(null), canvas = useRef(null), cta = useRef(null);
  const reduced = useReduced();
  const mobile = (root.current?.clientWidth ?? window.innerWidth) < 768;
  const [dog, setDog] = useState("grin");
  const [hover, setHover] = useState(false);
  const [flower, setFlower] = useState(null);
  const [cat, setCat] = useState("curl");
  const parts = useParticles(canvas, root, reduced, mobile);
  const timers = useRef([]);
  const later = (fn, ms) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  useEffect(() => {
    const el = root.current, sc = document.getElementById("frame-scroll");
    const onScroll = () => { if (!reduced) el.style.setProperty("--sy", String(Math.min(1, sc.scrollTop / 600))); };
    sc.addEventListener("scroll", onScroll, { passive: true });
    return () => sc.removeEventListener("scroll", onScroll);
  }, [reduced]);

  useEffect(() => {
    if (reduced || dog === "none") return undefined;
    const t = setInterval(() => { setDog((d) => (d === "grin" ? "blink" : d)); setTimeout(() => setDog((d) => (d === "blink" ? "grin" : d)), 160); }, 3800);
    return () => clearInterval(t);
  }, [reduced, dog]);

  const move = (e) => {
    if (reduced) return;
    const r = root.current.getBoundingClientRect(), mx = (e.clientX - r.left) / r.width * 2 - 1, my = (e.clientY - r.top) / r.height * 2 - 1;
    root.current.style.setProperty("--mx", mx.toFixed(3)); root.current.style.setProperty("--my", my.toFixed(3));
    if (e.pointerType === "mouse" && Math.random() < 0.18) parts.current.trail(e.clientX - r.left, e.clientY - r.top);
  };
  const sky = (e) => {
    if (reduced || e.target.closest("button,a")) return;
    const r = root.current.getBoundingClientRect(), y = e.clientY - r.top;
    if (y < r.height * 0.55) parts.current.burst(e.clientX - r.left, y);
  };
  const clickDog = () => {
    if (dog === "none") return;
    const b = cta.current.getBoundingClientRect(), r = root.current.getBoundingClientRect();
    setDog("none");
    setFlower({ x: b.left - r.left + b.width / 2, y: b.top - r.top + b.height / 2, k: Date.now() });
    later(() => { cta.current?.classList.add("m-cta-pop"); setFlower(null); }, reduced ? 0 : 900);
    later(() => cta.current?.classList.remove("m-cta-pop"), 1800);
    later(() => setDog("grin"), 7000);
  };
  const clickCat = () => {
    if (cat !== "curl") return;
    setCat("pounce");
    later(() => setCat("lick"), reduced ? 300 : 700);
    later(() => setCat("curl"), 3600);
  };
  const dogSrc = `m_dog_head_${dog === "none" ? "noflower" : hover && dog !== "blink" ? "wide" : dog}`;

  return (
    <section ref={root} data-testid="meadow-hero" data-reduced={reduced ? "true" : "false"} data-dog={dog} data-cat={cat} className={`meadow ${hover ? "is-hover" : ""}`}
      onPointerMove={move} onPointerDown={sky}>
      <div className="m-topscrim" aria-hidden="true" />
      <div className="m-layer m-sky" style={{ "--d": 4 }}><img src={M("m_sky_day")} alt="" className="m-day" /><img src={M("m_sky_night")} alt="" className="m-night" /></div>
      <div className="m-layer m-clouds" style={{ "--d": 8 }}><img src={M("m_clouds")} alt="" /></div>
      <div className="m-layer m-hills" style={{ "--d": 12 }}><img src={M("m_hills")} alt="" /></div>
      <div className="m-layer m-field" style={{ "--d": 18 }}>
        <img src={M("m_meadow")} alt="" className="m-meadow-img" />
        <img src={M("m_bunny")} alt="" className="m-bunny" data-testid="meadow-bunny" />
      </div>
      <div className="m-layer m-chars" style={{ "--d": 24 }}>
        <button type="button" data-testid="meadow-cat" aria-label="ginger cat. press enter to pounce on the butterfly" onClick={clickCat} className="m-cat">
          <img src={M(`m_cat_${cat}`)} alt="" />
          {cat === "lick" && <span className="m-say f-marker" data-testid="meadow-cat-say">…i meant to do that</span>}
        </button>
        <span className={`m-bfly ${cat === "pounce" ? "flee" : ""}`} data-testid="meadow-butterfly"><Butterfly /></span>
        <button type="button" data-testid="meadow-dog" aria-label="fluffy white dog with a flower. press enter to get the flower" onClick={clickDog}
          onPointerEnter={(e) => e.pointerType === "mouse" && setHover(true)} onPointerLeave={() => setHover(false)} onFocus={() => setHover(true)} onBlur={() => setHover(false)} className="m-dog">
          <img src={M("m_tail")} alt="" className="m-tail" />
          <span className="m-dog-rig">
            <img src={M("m_dog_body")} alt="" className="m-dog-part" data-testid="meadow-dog-body" />
            <span className="m-dog-head" data-testid="meadow-dog-head">
              <img src={M("m_dog_earL")} alt="" className="m-dog-part m-ear l" />
              <img src={M("m_dog_earR")} alt="" className="m-dog-part m-ear r" />
              <img src={M(dogSrc)} alt="" className="m-dog-part" data-testid="meadow-dog-img" />
            </span>
          </span>
        </button>
        <span className="m-bird" data-testid="meadow-bird"><Bird /></span>
      </div>
      <div className="m-layer m-fore" style={{ "--d": 34 }}><img src={M("m_fore")} alt="" /><div className="m-glow" aria-hidden="true">{GLOWS.map(([l, b, s], i) => <i key={i} style={{ left: `${l}%`, bottom: `${b}%`, width: s, height: s, animationDelay: `${-i * 0.7}s` }} />)}</div></div>
      <canvas ref={canvas} className="absolute inset-0 pointer-events-none z-[6]" aria-hidden="true" />
      {flower && <img key={flower.k} src={M("m_flower")} alt="" data-testid="meadow-flower" className="m-flower-fly" style={{ "--tx": `${flower.x}px`, "--ty": `${flower.y}px` }} />}
      <div className="m-copy">
        <div className="m-scrim" aria-hidden="true" />
        <div data-testid="meadow-wordmark" aria-label="sniffr" className="m-wordmark"><WordmarkText className="f-hero" /></div>
        <h1 data-testid="meadow-headline" className="m-headline">playdates for pets who sniff first.</h1>
        <p data-testid="meadow-tagline" className="m-tagline">where good boys meet good girls (and that one weird lizard)</p>
        <div className="m-ctas" data-testid="meadow-cta-bar">
          <button ref={cta} data-testid="meadow-cta-create" onClick={() => nav("/create")} className="btn btn-red text-[15px] sm:text-[16px]">make my pet's profile</button>
          <button data-testid="meadow-cta-near" onClick={() => nav("/swipe")} className="btn btn-paper text-[15px] sm:text-[16px]">find pets near me</button>
        </div>
      </div>
      <a data-testid="meadow-emergent-link" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="m-emergent">made with emergent ↗</a>
      <div className="m-phone" data-testid="meadow-phone" aria-hidden="true"><img src={M("phone_swipe")} alt="" /></div>
      <button type="button" data-testid="meadow-scroll-cue" aria-label="scroll down" className="m-cue" onClick={() => document.getElementById("landing-near-you-anchor")?.scrollIntoView({ behavior: "smooth" })}><Paw size={26} /></button>
    </section>
  );
};
