import { useEffect, useMemo, useRef, useState } from "react";
import { motion, useReducedMotion } from "framer-motion";
import { Volume2, VolumeX } from "lucide-react";
import { Paw, CatPaw, Heart } from "./Doodles";
import { Blobs } from "./Frame";

const STEPS = 8;
const GAP = 0.12;
let ctx = null;
const audio = () => { try { ctx = ctx || new (window.AudioContext || window.webkitAudioContext)(); if (ctx.state === "suspended") ctx.resume(); return ctx; } catch { return null; } };
const pat = (pitch = 1) => {
  const a = audio(); if (!a || a.state !== "running") return;
  const len = 0.07, buf = a.createBuffer(1, a.sampleRate * len, a.sampleRate), d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / d.length, 3);
  const src = a.createBufferSource(), f = a.createBiquadFilter(), g = a.createGain();
  f.type = "lowpass"; f.frequency.value = 700 * pitch; g.gain.value = 0.5;
  src.buffer = buf; src.connect(f).connect(g).connect(a.destination); src.start();
};
const boing = () => {
  const a = audio(); if (!a || a.state !== "running") return;
  const o = a.createOscillator(), g = a.createGain(), t = a.currentTime;
  o.type = "sine"; o.frequency.setValueAtTime(180, t); o.frequency.exponentialRampToValueAtTime(620, t + 0.12); o.frequency.exponentialRampToValueAtTime(260, t + 0.45);
  g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(0.35, t + 0.03); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.55);
  o.connect(g).connect(a.destination); o.start(t); o.stop(t + 0.6);
};

const trail = (side) => Array.from({ length: STEPS }, (_, i) => {
  const t = i / (STEPS - 1), dir = side === "dog" ? 1 : -1;
  const x0 = side === "dog" ? 6 : 94, x1 = side === "dog" ? 43 : 57;
  const ang = Math.atan2(-63 * 1.9, (x1 - x0)) * (180 / Math.PI) + 90;
  const off = (i % 2 ? 1 : -1) * 3.2;
  return { x: x0 + (x1 - x0) * t + off * 0.5, y: 97 - 63 * t + off * dir * 0.35, rot: ang, i };
});

const Print = ({ p, side, leaving, still }) => {
  const scatter = useMemo(() => ({ x: (Math.random() - 0.5) * 700, y: (Math.random() - 0.7) * 900, rotate: (Math.random() - 0.5) * 720 }), []);
  const Icon = side === "dog" ? Paw : CatPaw;
  const delay = still ? 0 : (p.i * 2 + (side === "cat" ? 1 : 0)) * GAP;
  return (
    <motion.div className="absolute -translate-x-1/2 -translate-y-1/2" style={{ left: `${p.x}%`, top: `${p.y}%`, filter: "blur(.8px)" }}
      initial={still ? false : { scale: 0, opacity: 0, rotate: p.rot }}
      animate={leaving ? { ...scatter, scale: 0, opacity: 0, transition: { duration: 0.6, ease: [0.3, 0, 0.6, 1] } }
        : { scale: [0, 1.15, 0.94, 1], opacity: 0.13 + 0.11 * (p.i / (STEPS - 1)), rotate: p.rot, transition: { delay, duration: 0.42 } }}>
      <motion.div animate={leaving || still ? {} : { scale: [1, 1.05, 1] }} transition={{ delay: 3.4 + p.i * 0.05, duration: 2.4, repeat: Infinity }}>
        <Icon size={(side === "dog" ? 46 : 32) * (window.innerWidth >= 1024 ? 1.9 : window.innerWidth >= 768 ? 1.4 : 1)} className="text-[var(--text)]" />
      </motion.div>
    </motion.div>
  );
};

export const Intro = ({ onDone }) => {
  const reduce = useReducedMotion();
  const [leaving, setLeaving] = useState(false);
  const [sound, setSound] = useState(localStorage.getItem("sniffr_sound") !== "0");
  const soundRef = useRef(sound);
  const exitT = useRef(null);
  useEffect(() => () => clearTimeout(exitT.current), []);
  soundRef.current = sound;
  const dog = useMemo(() => trail("dog"), []);
  const cat = useMemo(() => trail("cat"), []);
  const end = (STEPS * 2) * GAP;

  useEffect(() => {
    if (reduce) return undefined;
    const ts = Array.from({ length: STEPS * 2 }, (_, k) => setTimeout(() => soundRef.current && pat(k % 2 ? 1.6 : 1), k * GAP * 1000 + 60));
    ts.push(setTimeout(() => soundRef.current && boing(), (end + 0.15) * 1000));
    return () => ts.forEach(clearTimeout);
  }, [reduce, end]);

  useEffect(() => {
    const go = (e) => { if (e.target.closest?.("[data-intro-control]")) return; leave(); };
    window.addEventListener("pointerdown", go);
    window.addEventListener("keydown", go);
    return () => { window.removeEventListener("pointerdown", go); window.removeEventListener("keydown", go); };
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const leave = () => {
    if (leaving) return;
    audio();
    setLeaving(true);
    sessionStorage.setItem("sniffr_intro_seen", "1");
    exitT.current = setTimeout(onDone, reduce ? 50 : 520);
  };
  const toggle = () => { const n = !sound; setSound(n); localStorage.setItem("sniffr_sound", n ? "1" : "0"); if (n) { audio(); pat(); } };
  const d = (s) => (reduce ? 0 : s);

  return (
    <motion.div data-testid="intro-overlay" className="fixed inset-0 z-[60] bg-[var(--bg)] overflow-hidden cursor-pointer select-none" role="button" aria-label="tap anywhere to sniff in"
      animate={{ opacity: leaving ? 0 : 1 }} transition={{ duration: 0.3, delay: leaving ? 0.25 : 0 }} style={{ pointerEvents: leaving ? "none" : "auto" }}>
      <Blobs />
      <div className="absolute top-4 right-4 z-10 flex gap-2" data-intro-control>
        <button data-testid="intro-sound-toggle" aria-label={sound ? "mute sounds" : "turn sounds on"} onClick={toggle} className="min-tap rounded-full bg-[var(--surface)] shadow-soft flex items-center justify-center">{sound ? <Volume2 size={19} /> : <VolumeX size={19} />}</button>
        <button data-testid="intro-skip-button" onClick={leave} className="pill min-h-[44px]">skip</button>
      </div>
      {dog.map((p) => <Print key={`d${p.i}`} p={p} side="dog" leaving={leaving} still={reduce} />)}
      {cat.map((p) => <Print key={`c${p.i}`} p={p} side="cat" leaving={leaving} still={reduce} />)}
      <div className="absolute left-1/2 top-[27%] -translate-x-1/2 -translate-y-1/2">
        <motion.div initial={reduce ? false : { scale: 0, y: 20 }} animate={leaving ? { scale: 1.8, opacity: 0 } : { scale: [0, 1.25, 0.9, 1], y: 0 }}
          transition={{ delay: leaving ? 0 : d(end + 0.15), duration: leaving ? 0.3 : 0.55 }}>
          <Heart size={window.innerWidth >= 1024 ? 120 : 66} filled className="text-[var(--accent)]" />
        </motion.div>
        {[-1, 0, 1].map((k) => (
          <motion.div key={k} className="absolute left-1/2 top-0" initial={{ opacity: 0, x: 0, y: 0 }}
            animate={leaving ? { opacity: 0 } : { opacity: [0, 1, 0], x: k * 34, y: -70 - Math.abs(k) * 10 }} transition={{ delay: d(end + 0.45 + (k + 1) * 0.08), duration: 1.2 }}>
            <Heart size={16} filled className="text-[var(--accent)]" />
          </motion.div>
        ))}
        {leaving && Array.from({ length: 10 }, (_, k) => (
          <motion.div key={`b${k}`} className="absolute left-1/2 top-1/2" initial={{ x: 0, y: 0, scale: 1 }}
            animate={{ x: Math.cos(k * 0.63) * 140, y: Math.sin(k * 0.63) * 140, scale: 0, rotate: 180 }} transition={{ duration: 0.55 }}>
            <Heart size={14} filled className="text-[var(--accent)]" />
          </motion.div>
        ))}
      </div>
      <div className="absolute left-0 right-0 top-[40%] flex flex-col items-center">
        {!leaving && (
          <motion.div layoutId="sniffr-wordmark" className="f-display f-hero text-[64px] md:text-[110px] lg:text-[140px] lowercase text-[var(--text)] flex" transition={{ type: "spring", stiffness: 320, damping: 26 }}>
            {"sniffr".split("").map((ch, i) => (
              <motion.span key={i} initial={reduce ? false : { y: 40, opacity: 0, scale: 0.6 }} animate={{ y: 0, opacity: 1, scale: 1 }}
                transition={{ delay: d(end + 0.45 + i * 0.07), type: "spring", stiffness: 420, damping: 13 }}>{ch}</motion.span>
            ))}
          </motion.div>
        )}
        <motion.p initial={{ opacity: 0 }} animate={{ opacity: leaving ? 0 : 1 }} transition={{ delay: leaving ? 0 : d(end + 1.0) }} className="f-marker text-[26px] md:text-[36px] text-[var(--text-muted)] -mt-1">tinder, but for pets</motion.p>
      </div>
      <motion.p data-testid="intro-tap-hint" className="absolute bottom-16 left-0 right-0 text-center font-extrabold text-[15px] text-[var(--text)]"
        initial={{ opacity: 0 }} animate={leaving ? { opacity: 0 } : { opacity: [0.35, 1, 0.35] }} transition={{ delay: d(end + 1.4), duration: 1.8, repeat: Infinity }}>
        tap anywhere to sniff in
      </motion.p>
    </motion.div>
  );
};

export const shouldPlayIntro = () => new URLSearchParams(window.location.search).get("intro") === "1" || !sessionStorage.getItem("sniffr_intro_seen");
