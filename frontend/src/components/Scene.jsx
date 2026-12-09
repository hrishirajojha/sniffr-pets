import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { useTheme } from "../lib/theme";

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
const R = (i, m) => (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * m;
const STARS = Array.from({ length: 40 }, (_, i) => ({ x: R(i + 1, 100), y: R(i + 7, 70), s: 1.6 + R(i + 3, 2.2), d: -R(i + 5, 4) }));
const BLOBS = [["b1", "8%", "-6%", "46vw"], ["b2", "62%", "4%", "40vw"], ["b3", "28%", "52%", "44vw"], ["b4", "78%", "60%", "36vw"], ["b5", "-8%", "70%", "34vw"]];
const Dreamy = ({ dark }) => (
  <>
    <div className="scene-sky" />
    <div className="dream-blobs">{BLOBS.map(([c, l, t, w], i) => <span key={c} className={`dream-blob ${c}`} style={{ left: l, top: t, width: w, animationDelay: `${-i * 7}s` }} />)}</div>
    {dark && (
      <div data-testid="star-field" className="star-field">
        {STARS.map((st, i) => <i key={i} className="tw-star" style={{ left: `${st.x}%`, top: `${st.y}%`, width: st.s, height: st.s, animationDelay: `${st.d}s` }} />)}
        <div data-testid="scene-moon" className="scene-moon dream-moon" />
      </div>
    )}
    <div className="dream-grain" />
  </>
);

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
  const dark = useTheme() === "dark";
  return (
    <div data-testid="pet-scene" data-scene="dreamy" className="scene" aria-hidden="true">
      <Dreamy dark={dark} />
      <CatPeek />
      <ClickPaws />
    </div>
  );
};
