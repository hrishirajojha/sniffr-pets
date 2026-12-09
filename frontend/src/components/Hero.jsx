import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { useReducedMotion } from "framer-motion";
import { ChevronDown, Pause, Play } from "lucide-react";
import { http, imgSrc } from "../lib/api";
import { usePlay } from "./heroPlay";
import * as lofi from "../lib/lofi";

const H = (n) => `/hero/${n}.webp`;
// floating objects; m = also shown on phones (3 max)
const OBJECTS = [
  { id: "polaroid", cls: "left-[5%] top-[3%] lg:left-[7%] lg:top-[8%]", rot: -8, dur: "4.2s", depth: 18, m: true, to: (p) => `/pet/${p?.id || "seed02"}` },
  { id: "squeaky", img: "squeaky", w: 104, glass: true, cls: "left-[25%] top-[16%]", rot: 7, dur: "3.6s", depth: 26, to: () => "/swipe", label: "squeaky toy: go swiping" },
  { id: "ball", img: "ball", w: 78, cls: "right-[10%] top-[17%] lg:right-[27%] lg:top-[9%]", rot: -12, dur: "3.1s", depth: 34, m: true, to: () => "/world", label: "tennis ball: explore the world" },
  { id: "collar", img: "collar", w: 112, glass: true, cls: "right-[7%] top-[30%]", rot: 10, dur: "4.6s", depth: 22, to: () => "/create", label: "collar with name tag: make a profile" },
  { id: "bowl", img: "bowl", w: 132, cls: "right-[24%] bottom-[8%]", rot: -5, dur: "3.9s", depth: 14, to: () => "/top", label: "food bowl: most sniffed pets" },
  { id: "music", cls: "left-[5%] top-[25%] lg:left-auto lg:right-[5%] lg:top-[52%]", rot: 4, dur: "4.9s", depth: 12, m: true },
];

const Music = ({ inert }) => {
  const [on, setOn] = useState(lofi.isPlaying());
  useEffect(() => () => lofi.stop(), []);
  const toggle = () => { if (on) lofi.stop(); else lofi.play(); setOn(!on); };
  return (
    <div className="hero-glass rounded-[22px] px-3 py-2.5 flex items-center gap-2.5 w-[188px] lg:w-[214px]">
      <button data-testid={inert ? undefined : "hero-music-toggle"} tabIndex={inert ? -1 : 0} onClick={toggle} aria-label={on ? "pause zoomies lo-fi" : "play zoomies lo-fi"} aria-pressed={on}
        className="w-10 h-10 shrink-0 rounded-full bg-white text-[#1F3BE0] flex items-center justify-center">{on ? <Pause size={16} /> : <Play size={16} className="ml-0.5" />}</button>
      <div className="min-w-0 text-white">
        <div className="text-[10px] font-black uppercase tracking-wider opacity-90">now playing</div>
        <div className="text-[13px] font-black leading-tight truncate">zoomies lo-fi</div>
        <div className={`hero-eq ${on ? "on" : ""}`} aria-hidden="true"><i /><i /><i /><i /><i /></div>
      </div>
    </div>
  );
};

const Obj = ({ o, pet, inert }) => {
  const nav = useNavigate();
  const inner = o.id === "polaroid" ? (
    <div className="bg-white p-2 pb-6 rounded-[6px] shadow-[0_18px_30px_rgba(0,0,0,.28)] w-[92px] lg:w-[138px]">
      <img src={pet ? imgSrc(pet.photo_url) : "/hero/puppy.webp"} alt="" className="w-full aspect-square object-cover rounded-[3px] bg-[#FFE9A8]" draggable="false" />
      <div className="f-marker text-[15px] text-[#3B2A25] text-center mt-1 leading-none">{pet?.name || "biscuit"} ♡</div>
    </div>
  ) : o.id === "music" ? <Music inert={inert} /> : (
    <div className={o.glass ? "hero-glass rounded-[26px] p-3" : ""}><img src={H(o.img)} alt="" style={{ width: o.w }} className="hero-cut" draggable="false" /></div>
  );
  const style = { "--r": `${o.rot}deg`, "--d": o.depth };
  const cls = `absolute ${o.cls} ${o.m ? "" : "hidden lg:block"} hero-obj`;
  if (o.id === "music") return <div className={cls} style={style} data-testid={inert ? undefined : "hero-obj-music"}><div className="bob" style={{ animationDuration: o.dur }}>{inner}</div></div>;
  return (
    <button type="button" tabIndex={inert ? -1 : 0} data-testid={inert ? undefined : `hero-obj-${o.id}`} aria-label={o.label || `${pet?.name || "a demo pet"}'s polaroid: open profile`}
      onClick={() => nav(o.to(pet))} className={cls} style={style}>
      <div className="bob" style={{ animationDuration: o.dur, animationDelay: `-${o.depth / 10}s` }}>{inner}</div>
    </button>
  );
};

// wordmark + objects; rendered twice (page + magnified copy inside the sniff lens)
const Stage = ({ pet, inert }) => (
  <div className="absolute inset-0" aria-hidden={inert || undefined}>
    <div className="absolute inset-x-0 top-[36%] lg:top-[9%] flex justify-center pointer-events-none">
      <div data-testid={inert ? undefined : "hero-wordmark"} className="f-hero text-white leading-none select-none text-[30vw] lg:text-[22vw] tracking-[-0.045em]">sniffr</div>
    </div>
    {OBJECTS.map((o) => <Obj key={o.id} o={o} pet={pet} inert={inert} />)}
  </div>
);

const HINTS = [["Del / Backspace", "tidy the yarn"], ["Click", "the cat pounces"], ["S", "sniff lens"], ["+ / −", "bigger / smaller lens"]];

export const Hero = ({ me }) => {
  const nav = useNavigate();
  const reduced = useReducedMotion();
  const [mode, setModeS] = useState("cat");
  const [idle, setIdleS] = useState(false);
  const [pet, setPet] = useState(null);
  const modeRef = useRef("cat"), lensR = useRef(150), idleRef = useRef(false);
  const hero = useRef(null), canvas = useRef(null), cursor = useRef(null), hang = useRef(null), boop = useRef(null), lensEl = useRef(null), lensIn = useRef(null);
  const parts = useRef({});
  const lens = useRef(null);
  const setMode = (m) => { modeRef.current = m; setModeS(m); };
  const setIdle = (v) => { if (idleRef.current !== v) { idleRef.current = v; setIdleS(v); } };
  useEffect(() => { http.get("/pets/seed02").then((r) => setPet(r.data)).catch(() => {}); }, []);
  lens.current = (x, y, on) => {
    const e = lensEl.current, i = lensIn.current;
    if (!e) return;
    const r = lensR.current, Z = 1.9;
    e.style.opacity = on ? "1" : "0";
    e.style.width = e.style.height = `${r * 2}px`;
    e.style.transform = `translate(${x - r}px, ${y - r}px)`;
    i.style.transform = `translate(${r - x * Z}px, ${r - y * Z}px) scale(${Z})`;
  };
  usePlay({ hero, canvas, cursor, hang, parts, boop, mode: modeRef, lens, setIdle, reduced });
  useEffect(() => {
    const el = hero.current;
    const tilt = (e) => { const r = el.getBoundingClientRect(); el.style.setProperty("--mx", ((e.clientX - r.left) / r.width - 0.5).toFixed(3)); el.style.setProperty("--my", ((e.clientY - r.top) / r.height - 0.5).toFixed(3)); };
    const sc = document.getElementById("frame-scroll");
    const scroll = () => el.style.setProperty("--sy", String(sc.scrollTop));
    const key = (e) => {
      if (e.target.closest?.("input,textarea")) return;
      if (e.key === "s" || e.key === "S") setMode(modeRef.current === "sniff" ? "cat" : "sniff");
      if (e.key === "+" || e.key === "=") lensR.current = Math.min(260, lensR.current + 20);
      if (e.key === "-" || e.key === "_") lensR.current = Math.max(90, lensR.current - 20);
    };
    el.addEventListener("pointermove", tilt); sc?.addEventListener("scroll", scroll, { passive: true }); window.addEventListener("keydown", key);
    return () => { el.removeEventListener("pointermove", tilt); sc?.removeEventListener("scroll", scroll); window.removeEventListener("keydown", key); };
  }, []);
  const dog = mode === "dog";
  return (
    <section ref={hero} data-testid="hero-section" aria-label="sniffr" data-mode={mode} data-idle={idle} className={`hero-field relative overflow-hidden w-full h-[calc(100svh-196px)] lg:h-[calc(100svh-188px)] min-h-[600px] ${reduced ? "" : "hero-play"}`}>
      <div className="hero-grain" aria-hidden="true" />
      <canvas ref={canvas} data-testid="hero-yarn-canvas" className="absolute inset-0 pointer-events-none z-[2]" aria-hidden="true" />
      <div className="absolute inset-0 z-[1]"><Stage pet={pet} /></div>
      {!reduced && (
        <div ref={hang} data-testid="hero-hanger" className="absolute left-0 top-0 z-[3] pointer-events-none will-change-transform" style={{ transformOrigin: "0 0" }}>
          {dog ? <img src={H("dog_hang")} alt="" data-testid="hero-dog" className="hero-cut absolute -left-[36px] -top-[8px] w-[72px] max-w-none" /> : (
            <div data-testid="hero-cat" className="absolute -left-[28px] -top-[10px] w-[56px] h-[172px]">
              <img ref={(n) => { parts.current.tail = n; }} src={H("cat_tail")} alt="" data-testid="hero-cat-tail" className="hero-cut absolute left-[34px] top-[118px] w-[54px] max-w-none origin-top-left" />
              <img src={H("cat_body")} alt="" data-testid="hero-cat-body" className="hero-cut absolute inset-0 w-full h-full" />
              <img ref={(n) => { parts.current.paw = n; }} src={H("cat_paw")} alt="" data-testid="hero-cat-paw" className="hero-cut absolute left-[30px] top-[52px] w-[50px] origin-left" />
              <img ref={(n) => { parts.current.head = n; }} src={H("cat_head")} alt="" data-testid="hero-cat-head" className="hero-cut absolute -left-[6px] -top-[16px] w-[68px] max-w-none origin-bottom" />
              <span ref={(n) => { parts.current.yawn = n; }} className="absolute left-[54px] -top-[26px] text-white text-[13px] font-black opacity-0 transition-opacity duration-700" data-testid="hero-yawn">yawn~ z z</span>
            </div>
          )}
        </div>
      )}
      {reduced && (
        <div data-testid="hero-static-pets" className="absolute inset-x-0 top-[36%] lg:top-[9%] z-[3] pointer-events-none flex justify-center pt-[6vw]">
          <div className="relative w-[78vw] lg:w-[60vw]">
            <img src={H("cat_head")} alt="a cat sitting on the wordmark" className="hero-cut absolute left-[46%] -top-[10vw] lg:-top-[7vw] w-[14vw] lg:w-[8vw]" data-testid="hero-static-cat" />
            <img src={H("puppy")} alt="" data-testid="hero-static-puppy" className="hero-cut absolute right-[2%] top-[4vw] w-[18vw] lg:w-[9vw]" />
          </div>
        </div>
      )}
      {!reduced && <img ref={cursor} src={H(dog ? "kitten" : "puppy")} alt="" data-testid="hero-cursor-pet" className="hero-cut absolute left-0 top-0 w-[44px] z-[6] pointer-events-none will-change-transform" />}
      <div ref={boop} data-testid="hero-boop" className="absolute left-0 top-0 z-[7] pointer-events-none opacity-0 f-display text-white text-[18px]" aria-live="polite">♥ boop!</div>
      {!reduced && (
        <div ref={lensEl} data-testid="hero-lens" className="hero-lens absolute left-0 top-0 z-[5] pointer-events-none opacity-0" aria-hidden="true">
          <div ref={lensIn} className="absolute left-0 top-0 origin-top-left" style={{ width: hero.current?.clientWidth || "100%", height: hero.current?.clientHeight || "100%" }}><Stage pet={pet} inert /></div>
          <svg className="absolute -right-1 bottom-2 w-9 h-9" viewBox="0 0 40 40" aria-hidden="true"><circle cx="20" cy="20" r="18" fill="#fff" /><path d="M11 18c0-5 4-7 9-7s9 2 9 7-5 9-9 9-9-4-9-9z" fill="#3B2A25" /><ellipse cx="16" cy="18" rx="2" ry="1.6" fill="#fff" /><ellipse cx="24" cy="18" rx="2" ry="1.6" fill="#fff" /></svg>
        </div>
      )}
      <div role="radiogroup" aria-label="play mode" data-testid="hero-mode-toggle" className="absolute right-4 top-4 lg:right-6 lg:top-6 z-[8] hero-glass rounded-full p-1 flex">
        {["cat", "dog", "sniff"].map((m) => (
          <button key={m} role="radio" aria-checked={mode === m} data-testid={`hero-mode-${m}`} onClick={() => setMode(m)}
            className={`min-h-[40px] px-4 rounded-full text-[13px] font-black transition-colors ${mode === m ? "bg-white text-[#1F3BE0]" : "text-white"}`}>{m}</button>
        ))}
      </div>
      <div className="absolute left-5 right-5 bottom-16 lg:left-12 lg:bottom-10 lg:right-auto lg:max-w-[720px] z-[8]">
        <h1 data-testid="landing-hero-tagline" className="f-display f-hero text-white text-[34px] md:text-[52px] lg:text-[60px] leading-[0.95] tracking-[-0.02em]">the cutest corner of the internet</h1>
        <p className="text-white text-[15px] lg:text-[18px] font-extrabold mt-3">swipe, match and plan playdates for your pet.</p>
        <div className="mt-5 flex flex-col sm:flex-row gap-3">
          <button data-testid="landing-cta-create-profile" onClick={() => nav(me ? `/pet/${me.id}` : "/create")} className="btn btn-red text-[16px]">{me ? `${me.name}'s profile` : "make my pet's profile"}</button>
          <button data-testid="landing-cta-quick-swipe" onClick={() => nav("/swipe")} className="btn hero-pill-white text-[16px]">just let me swipe</button>
        </div>
      </div>
      <ul data-testid="hero-kbd-hints" className="hidden lg:flex absolute right-6 bottom-6 z-[8] flex-col items-end gap-1.5" aria-label="keyboard shortcuts">
        {HINTS.map(([k, t]) => <li key={k} className="hero-glass rounded-full px-3 py-1 text-[11.5px] font-extrabold text-white"><b className="font-black">{k}</b> — {t}</li>)}
      </ul>
      <p data-testid="hero-tap-hint" className="lg:hidden absolute right-4 top-[68px] z-[8] hero-glass rounded-full px-3 py-1 text-[12px] font-extrabold text-white">tap to play</p>
      <button data-testid="hero-scroll-down" aria-label="scroll to how it works" onClick={() => document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" })}
        className="absolute left-1/2 -translate-x-1/2 bottom-3 z-[8] w-11 h-11 rounded-full hero-glass text-white flex items-center justify-center bob"><ChevronDown size={22} /></button>
    </section>
  );
};
