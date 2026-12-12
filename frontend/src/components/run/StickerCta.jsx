import { useLayoutEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";

const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const rnd = (a, b) => a + Math.random() * (b - a);

// bite cut-outs in sticker units (1200×720): a crescent off the top-right edge with 6 tooth notches, canines at both ends
const BITES = {
  bone: { c: [1112, 168], r: 108, from: 78, to: 196, ring: "#E2C9A0", dot: "#CFAE7E", crumbs: ["#F3E6CC", "#E2C9A0", "#CFAE7E"] },
  fish: { c: [905, 222], r: 106, from: 38, to: 160, ring: "#E9B8B0", dot: "#D99A90", crumbs: ["#F7DCD6", "#E9B8B0", "#D99A90"] },
};
const TEETH = [31, 21, 17, 18, 22, 32];
const circle = (x, y, r) => `M${(x - r).toFixed(1)} ${y.toFixed(1)}a${r} ${r} 0 1 0 ${2 * r} 0a${r} ${r} 0 1 0 ${-2 * r} 0z`;
const biteShape = (b) => {
  const pt = (deg, d) => { const a = (deg * Math.PI) / 180; return [b.c[0] + Math.cos(a) * d, b.c[1] + Math.sin(a) * d]; };
  const teeth = TEETH.map((r, i) => [...pt(b.from + ((b.to - b.from) * i) / (TEETH.length - 1), b.r), r]);
  const path = circle(b.c[0], b.c[1], b.r) + teeth.map((t) => circle(...t)).join("");
  const dots = [0.08, 0.27, 0.45, 0.62, 0.8, 0.95].map((u, i) => [...pt(b.from + (b.to - b.from) * u, b.r + 34 + (i % 3) * 9), 4 + (i % 2) * 2]);
  const svg = `<svg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 1200 720' preserveAspectRatio='none'><defs><mask id='m'><rect width='1200' height='720' fill='white'/><path d='${path}' fill='black'/></mask></defs><rect width='1200' height='720' mask='url(%23m)'/></svg>`;
  const mid = pt((b.from + b.to) / 2, b.r * 0.8);
  return { path, dots, mask: `url("data:image/svg+xml,${svg}")`, at: [mid[0] / 1200, mid[1] / 720] };
};

// crumbs fly up and out from the bite, then fall, spin and fade (0.9s)
const burst = (host, x, y, colors) => {
  const cv = document.createElement("canvas"), W = 520, H = 620, dpr = Math.min(2, window.devicePixelRatio || 1);
  cv.width = W * dpr; cv.height = H * dpr;
  cv.style.cssText = `position:absolute;left:${x - W / 2}px;top:${y - 160}px;width:${W}px;height:${H}px;pointer-events:none;z-index:7`;
  cv.setAttribute("data-testid", "stk-crumbs");
  host.appendChild(cv);
  const g = cv.getContext("2d"); g.scale(dpr, dpr);
  const bits = Array.from({ length: 14 }, () => {
    const a = rnd(-160, -20) * Math.PI / 180, v = rnd(150, 330), s = rnd(4, 10);
    const n = 4 + Math.floor(Math.random() * 3);
    return { x: W / 2, y: 160, vx: Math.cos(a) * v, vy: Math.sin(a) * v, rot: rnd(0, 6), vr: rnd(-9, 9), col: colors[Math.floor(Math.random() * colors.length)],
      pts: Array.from({ length: n }, (_, i) => { const t = (i / n) * Math.PI * 2; const r = (s / 2) * rnd(0.6, 1.1); return [Math.cos(t) * r, Math.sin(t) * r]; }) };
  });
  let t0 = 0, last = 0;
  const step = (now) => {
    if (!t0) { t0 = now; last = now; }
    const t = (now - t0) / 1000, dt = Math.min(0.05, (now - last) / 1000); last = now;
    g.clearRect(0, 0, W, H);
    if (t >= 0.9) { cv.remove(); return; }
    g.globalAlpha = 1 - (t / 0.9) ** 2;
    bits.forEach((b) => {
      b.vy += 1100 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.rot += b.vr * dt;
      g.save(); g.translate(b.x, b.y); g.rotate(b.rot); g.fillStyle = b.col; g.beginPath();
      b.pts.forEach(([px, py], i) => (i ? g.lineTo(px, py) : g.moveTo(px, py)));
      g.closePath(); g.fill(); g.restore();
    });
    requestAnimationFrame(step);
  };
  requestAnimationFrame(step);
};

// die-cut sticker link: real text centred in a fixed box over the sticker; one bite, a jolt and crumbs on click
export const StickerCta = ({ to, label, art, kind, testId }) => {
  const nav = useNavigate();
  const link = useRef(null);
  const box = useRef(null);
  const txt = useRef(null);
  const [bit, setBit] = useState(false);
  const bite = useMemo(() => biteShape(BITES[kind]), [kind]);
  useLayoutEffect(() => {
    const fit = () => {
      const el = txt.current, b = box.current;
      const mobile = window.innerWidth < 768;
      let size = mobile ? 13 : 18;
      const min = mobile ? 11 : 12;
      el.style.fontSize = `${size}px`;
      while (size > min && el.scrollWidth > b.clientWidth) { size -= 1; el.style.fontSize = `${size}px`; }
      size += 1; el.style.fontSize = `${size}px`;
      el.dataset.size = String(size);
    };
    fit();
    document.fonts?.ready.then(fit);
    window.addEventListener("resize", fit);
    return () => window.removeEventListener("resize", fit);
  }, []);
  const go = (e) => {
    e.preventDefault();
    if (bit) return;
    setBit(true);
    if (reducedMotion()) { setTimeout(() => nav(to), 150); return; }
    const host = link.current.closest(".rh") || document.body, h = host.getBoundingClientRect(), r = link.current.getBoundingClientRect();
    burst(host, r.left - h.left + r.width * bite.at[0], r.top - h.top + r.height * bite.at[1], BITES[kind].crumbs);
    setTimeout(() => nav(to), 750);
  };
  const cut = bit ? { WebkitMaskImage: bite.mask, maskImage: bite.mask, WebkitMaskSize: "100% 100%", maskSize: "100% 100%" } : undefined;
  return (
    <Link ref={link} to={to} onClick={go} data-testid={testId} data-bit={bit ? "true" : "false"} aria-label={label.join(" ")} className={`stk stk-${kind}${bit ? " is-bit" : ""}`}>
      <span className="stk-body" style={cut}>
        <img className="stk-img" src={art} alt="" draggable="false" />
        {bit && (
          <svg className="stk-bite" data-testid={`${testId}-bite`} viewBox="0 0 1200 720" preserveAspectRatio="none" aria-hidden="true" style={{ WebkitMaskImage: `url(${art})`, maskImage: `url(${art})`, WebkitMaskSize: "100% 100%", maskSize: "100% 100%" }}>
            <path d={bite.path} fill="none" stroke={BITES[kind].ring} strokeWidth="30" strokeLinejoin="round" />
            {bite.dots.map(([x, y, r], i) => <circle key={i} cx={x} cy={y} r={r} fill={BITES[kind].dot} />)}
          </svg>
        )}
      </span>
      <span ref={box} className="stk-box" aria-hidden="true">
        <span ref={txt} className="stk-text" data-testid={`${testId}-label`}>{label[0]}<br className="m-only" />{" "}{label[1]}</span>
      </span>
    </Link>
  );
};
