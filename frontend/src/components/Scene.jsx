import { useEffect, useMemo, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "../lib/theme";
import { getActivePet } from "../lib/api";

const I = {
  paw: '<ellipse cx="20" cy="26" rx="8" ry="6.5"/><circle cx="10" cy="16" r="3.2"/><circle cx="16.5" cy="10" r="3.2"/><circle cx="23.5" cy="10" r="3.2"/><circle cx="30" cy="16" r="3.2"/>',
  bone: '<path d="M10 14a4 4 0 1 1 5-4l12 12a4 4 0 1 1 3 5 4 4 0 1 1-5 4L13 19a4 4 0 1 1-3-5z"/>',
  fish: '<path d="M5 20c6-8 17-8 23 0-6 8-17 8-23 0z"/><path d="M28 20l7-6v12z"/><circle cx="11" cy="18.5" r="1"/>',
  yarn: '<circle cx="20" cy="20" r="11"/><path d="M11 15c6 1 13 7 16 14M10 22c6-1 12 2 15 8M15 10c5 3 11 10 13 17"/><path d="M31 25c4 3 5 7 2 9"/>',
  tennis: '<circle cx="20" cy="20" r="11"/><path d="M11 13c5 4 5 10 0 14M29 13c-5 4-5 10 0 14"/>',
  mouse: '<path d="M8 25c0-6 6-10 13-10s10 5 10 10z"/><circle cx="25" cy="14" r="3.5"/><path d="M8 25c-3 0-5 3-3 6"/><circle cx="27" cy="21" r=".8"/>',
  feather: '<path d="M29 7C16 9 10 20 11 31c9 0 18-8 18-24z"/><path d="M8 34L24 13M14 25h7M17 20h7"/>',
  carrot: '<path d="M14 15l12 2-8 19z"/><path d="M19 15c-2-4-1-7 1-9M21 15c1-4 4-6 7-6M17 15c-4-2-6-1-8 1"/>',
  heart: '<path d="M20 31C10 24 7 19 9 14c2-4 8-5 11 0 3-5 9-4 11 0 2 5-1 10-11 17z"/>',
  bubble: '<circle cx="16" cy="22" r="7"/><circle cx="27" cy="12" r="4"/><path d="M13 19a3 3 0 0 1 3-3"/>',
  weed: '<path d="M20 36c-6-6 6-10 0-16s6-10 0-16"/><path d="M20 26c4-1 6 0 8 2M20 14c-4-1-6 0-8 2"/>',
  seed: '<ellipse cx="14" cy="20" rx="3" ry="5" transform="rotate(-25 14 20)"/><ellipse cx="25" cy="15" rx="3" ry="5" transform="rotate(20 25 15)"/><ellipse cx="23" cy="28" rx="3" ry="5" transform="rotate(-10 23 28)"/>',
  leaf: '<path d="M9 31C9 17 18 9 31 9c0 13-8 22-22 22z"/><path d="M9 31L24 16"/>',
};
const SETS = {
  dog: ["paw", "bone", "tennis", "heart", "bone", "paw", "tennis", "heart", "paw"],
  cat: ["paw", "fish", "yarn", "mouse", "feather", "heart", "fish", "yarn", "paw"],
  rabbit: ["carrot", "paw", "heart", "leaf", "carrot", "paw", "leaf", "heart", "carrot"],
  bird: ["feather", "seed", "heart", "leaf", "feather", "paw", "seed", "heart", "leaf"],
  fish: ["bubble", "fish", "weed", "heart", "bubble", "fish", "bubble", "weed", "heart"],
  guest: ["paw", "bone", "fish", "yarn", "tennis", "mouse", "feather", "carrot", "heart"],
};
const kindOf = (s) => (SETS[s] ? s : s ? "guest" : "guest");

const tile = (kind, color) => {
  const icons = SETS[kind].map((k, i) => {
    const x = (i % 3) * 120 + (Math.floor(i / 3) % 2 ? 60 : 18), y = Math.floor(i / 3) * 120 + 22, r = ((i * 47) % 70) - 35;
    return `<g transform="translate(${x} ${y}) rotate(${r} 20 20)">${I[k]}</g>`;
  }).join("");
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="360" height="360" fill="none" stroke="${color}" stroke-width="2.6" stroke-linecap="round" stroke-linejoin="round">${icons}</svg>`;
  return `url("data:image/svg+xml,${encodeURIComponent(svg)}")`;
};

const Cloud = ({ top, dur, delay, scale }) => (
  <svg viewBox="0 0 120 50" className="scene-cloud" style={{ top, width: 130 * scale, animationDuration: `${dur}s`, animationDelay: `${delay}s` }}>
    <path d="M18 44c-10 0-14-12-5-16 0-10 13-14 19-7 4-12 24-13 29 0 9-7 24-1 22 10 10 0 12 13 2 13z" fill="#fff" opacity=".92" />
  </svg>
);

const seeded = (seed) => () => { seed |= 0; seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; };
const R = seeded(20261208);
const STARS = Array.from({ length: 56 }, () => ({ x: R() * 100, y: R() * 64, s: 2 + R() * 2.2, d: -R() * 4, dur: 2.6 + R() * 2.4 }));
const FLIES = Array.from({ length: 12 }, () => ({ x: R() * 96, b: 4 + R() * 22, d: -R() * 9, dur: 7 + R() * 6 }));
const rnd = (i, m) => (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * m;
const Night = () => (
  <>
    <div data-testid="star-field" className="star-field" aria-hidden="true">
      {STARS.map((st, i) => <i key={i} className="tw-star" style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, animationDelay: `${st.d}s`, animationDuration: `${st.dur}s` }} />)}
    </div>
    <div data-testid="scene-moon" className="scene-moon" />
    {FLIES.map((f, i) => (
      <i key={i} className="firefly" style={{ left: `${f.x}%`, bottom: `${f.b}%`, animationDelay: `${f.d}s`, animationDuration: `${f.dur}s` }} />
    ))}
  </>
);
const Day = ({ kind }) => (
  <>
    <Cloud top="7%" dur={130} delay={-20} scale={1.1} />
    <Cloud top="15%" dur={170} delay={-90} scale={0.8} />
    <Cloud top="4%" dur={210} delay={-150} scale={1.4} />
    {kind === "cat" && <div className="sunbeams" />}
  </>
);

const Hydrant = () => (
  <svg viewBox="0 0 30 46" width="30" height="46"><path d="M8 14a7 7 0 0 1 14 0v28H8z" fill="#FF8A73" /><rect x="5" y="12" width="20" height="4" rx="2" fill="#E86F58" /><rect x="3" y="22" width="24" height="6" rx="3" fill="#E86F58" /><rect x="6" y="40" width="18" height="5" rx="2" fill="#E86F58" /></svg>
);
const Ball = ({ c = "#D9EE6B" }) => <svg viewBox="0 0 20 20" width="18" height="18"><circle cx="10" cy="10" r="9" fill={c} /><path d="M3 5c4 3 4 7 0 10M17 5c-4 3-4 7 0 10" stroke="#fff" strokeWidth="1.6" fill="none" /></svg>;
const Carrot = ({ s = 1 }) => <svg viewBox="0 0 24 34" width={24 * s} height={34 * s}><path d="M7 14h10l-5 18z" fill="#FF9B5E" /><path d="M12 14c-3-5-2-9 0-12M12 14c2-5 6-7 9-6M12 14c-4-3-7-3-9-1" stroke="#7FCB8F" strokeWidth="2.6" fill="none" strokeLinecap="round" /></svg>;
const Yarn = () => <svg viewBox="0 0 30 30" width="30" height="30"><circle cx="15" cy="15" r="12" fill="#FFB4C2" /><path d="M5 12c7 1 14 7 17 14M6 20c6-1 11 2 13 7M10 5c5 3 11 9 13 16" stroke="#fff" strokeWidth="1.6" fill="none" /></svg>;
const Pot = () => (
  <svg viewBox="0 0 50 70" width="50" height="70"><path d="M25 38C14 30 10 16 16 6c4 8 8 18 9 32zM25 38c10-9 16-20 12-32-6 7-10 18-12 32zM25 38c-8-4-17-4-22 2 7 3 15 3 22-2z" fill="#7FCB8F" /><path d="M10 38h30l-4 30H14z" fill="#E59A70" /><rect x="8" y="36" width="34" height="6" rx="3" fill="#D3835A" /></svg>
);

const Ground = ({ kind, dark }) => {
  const back = dark ? "#1E1A2A" : "#D3F0DC", front = dark ? "#16131F" : "#BFE6CC";
  if (kind === "fish") return (
    <div className="scene-ground" aria-hidden="true">
      {[6, 14, 31, 58, 77, 90].map((l, i) => <svg key={l} viewBox="0 0 30 120" className="seaweed" style={{ left: `${l}%`, height: 90 + (i % 3) * 30, animationDelay: `${-i}s` }}><path d="M15 120c-10-15 10-25 0-40s10-25 0-40S25 15 15 0" stroke={dark ? "#24332E" : "#9ED9B4"} strokeWidth="7" fill="none" strokeLinecap="round" /></svg>)}
      {Array.from({ length: 10 }).map((_, i) => <i key={i} className="bubble" style={{ left: `${rnd(i + 23, 96)}%`, animationDelay: `${-rnd(i + 29, 14)}s`, width: 8 + rnd(i + 31, 14), height: 8 + rnd(i + 31, 14) }} />)}
    </div>
  );
  if (kind === "cat") return (
    <div className="scene-ground" aria-hidden="true">
      <div className="absolute left-0 right-0 bottom-0 h-[34px]" style={{ background: dark ? "#2A2133" : "#F1D2B2", boxShadow: dark ? "0 -6px 0 #33283E" : "0 -6px 0 #F8E1C8" }} />
      <div className="absolute bottom-[30px] left-[6%]"><Pot /></div>
      <div className="absolute bottom-[30px] right-[12%]"><Yarn /></div>
      <div className="absolute bottom-[34px] right-[26%] opacity-90"><svg viewBox="0 0 40 20" width="40" height="20"><path d="M3 10c6-8 18-8 24 0-6 8-18 8-24 0zM27 10l9-6v12z" fill="#9EC6EE" /></svg></div>
    </div>
  );
  return (
    <div className="scene-ground" aria-hidden="true">
      <svg viewBox="0 0 1440 200" preserveAspectRatio="none" className="absolute bottom-0 left-0 w-full h-full">
        <path d="M0 120C200 60 380 70 560 110s360 40 520-10 280-30 360 0V200H0z" fill={back} />
        <path d="M0 160c180-40 360-50 540-20s420 40 600 0 230-20 300-10V200H0z" fill={front} />
      </svg>
      {!dark && (kind === "dog" || kind === "guest") && <div className="absolute right-[14%] bottom-[38%] sm:bottom-[46%]"><Hydrant /></div>}
      {!dark && kind === "dog" && [[22, 14], [48, 10], [70, 16]].map(([l, b]) => <div key={l} className="absolute" style={{ left: `${l}%`, bottom: `${b}%` }}><Ball /></div>)}
      {!dark && kind === "guest" && <><div className="absolute left-[30%] bottom-[12%]"><Ball /></div><div className="absolute left-[62%] bottom-[10%] scale-75"><Yarn /></div></>}
      {kind === "rabbit" && [8, 20, 34, 52, 66, 80, 92].map((l, i) => <div key={l} className="absolute" style={{ left: `${l}%`, bottom: `${8 + (i % 3) * 6}%`, opacity: dark ? 0.5 : 1 }}><Carrot s={0.8 + (i % 2) * 0.3} /></div>)}
      {kind === "bird" && (
        <svg viewBox="0 0 300 80" className="absolute left-0 w-[min(46vw,420px)]" style={{ bottom: "auto", top: "-55vh" }}>
          <path d="M0 40c80 0 150 10 290 30" stroke={dark ? "#2E2638" : "#C9A27E"} strokeWidth="9" fill="none" strokeLinecap="round" />
          {[60, 130, 200, 250].map((x, i) => <ellipse key={x} cx={x} cy={i % 2 ? 58 : 28} rx="14" ry="7" fill={dark ? "#23303A" : "#9ED9B4"} transform={`rotate(${i % 2 ? 25 : -25} ${x} ${i % 2 ? 58 : 28})`} />)}
        </svg>
      )}
    </div>
  );
};

const ClickPaws = () => {
  const [paws, setPaws] = useState([]);
  useEffect(() => {
    let n = 0;
    const on = (e) => {
      const id = ++n;
      setPaws((p) => [...p.slice(-7), { id, x: e.clientX, y: e.clientY, r: Math.round(Math.random() * 50 - 25) }]);
      setTimeout(() => setPaws((p) => p.filter((q) => q.id !== id)), 1300);
    };
    window.addEventListener("pointerdown", on);
    return () => window.removeEventListener("pointerdown", on);
  }, []);
  return paws.map((p) => (
    <svg key={p.id} data-testid="click-paw" viewBox="0 0 40 40" className="click-paw" style={{ left: p.x - 14, top: p.y - 14, "--r": `${p.r}deg` }}>
      <g fill="currentColor" dangerouslySetInnerHTML={{ __html: I.paw }} />
    </svg>
  ));
};

const CatPeek = () => {
  const [x, setX] = useState(null);
  useEffect(() => {
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return undefined;
    let t;
    const loop = () => { t = setTimeout(() => { setX(8 + Math.random() * 78); setTimeout(() => setX(null), 3200); loop(); }, 36000 + Math.random() * 9000); };
    loop();
    return () => clearTimeout(t);
  }, []);
  return (
    <AnimatePresence>
      {x !== null && (
        <motion.svg key="cat" data-testid="peeking-cat" viewBox="0 0 80 60" className="absolute bottom-0 w-[74px] z-[2]" style={{ left: `${x}%` }}
          initial={{ y: 70 }} animate={{ y: 14 }} exit={{ y: 70 }} transition={{ type: "spring", stiffness: 140, damping: 14 }}>
          <path d="M10 60V26L16 4l14 14h20L64 4l6 22v34z" fill="#8A7A9A" />
          <path d="M18 10l2 8M62 10l-2 8" stroke="#FFC9C9" strokeWidth="4" strokeLinecap="round" />
          <circle cx="29" cy="34" r="4" fill="#FFF3E8" /><circle cx="51" cy="34" r="4" fill="#FFF3E8" />
          <circle cx="30" cy="35" r="2.2" fill="#2A1F1C" /><circle cx="52" cy="35" r="2.2" fill="#2A1F1C" />
          <path d="M37 42l3 2 3-2" stroke="#2A1F1C" strokeWidth="2" fill="none" strokeLinecap="round" />
          <path d="M8 40l14 2M8 46l14-1M72 40l-14 2M72 46l-14-1" stroke="#FFF3E8" strokeWidth="1.4" />
        </motion.svg>
      )}
    </AnimatePresence>
  );
};

export const Scene = () => {
  const theme = useTheme();
  const dark = theme === "dark";
  const kind = kindOf(getActivePet()?.species);
  const wall = useMemo(() => tile(kind, dark ? "#FFF3E8" : "#3B2A25"), [kind, dark]);
  return (
    <div data-testid="pet-scene" data-scene={kind} className="scene" aria-hidden="true">
      <div className="scene-sky" />
      {dark ? <Night /> : <Day kind={kind} />}
      <div data-testid="doodle-wallpaper" className="scene-wall" style={{ backgroundImage: wall }} />
      <Ground kind={kind} dark={dark} />
      <CatPeek />
      <ClickPaws />
    </div>
  );
};
