import { useId, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";

const DEPTH = 12;
const BITE = [25, 50, 75].map((a) => [264 + 27 * Math.cos((a * Math.PI) / 180), 30 - 27 * Math.sin((a * Math.PI) / 180)]);
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const Shape = ({ fill }) => (
  <g fill={fill}>
    <circle cx="36" cy="30" r="28" /><circle cx="36" cy="74" r="28" />
    <circle cx="264" cy="30" r="28" /><circle cx="264" cy="74" r="28" />
    <rect x="30" y="27" width="240" height="50" rx="6" />
  </g>
);

const Layer = ({ mask, children, z, className = "bone-layer" }) => (
  <svg className={className} viewBox="0 0 300 104" style={z ? { transform: `translateZ(${z}px)` } : undefined} aria-hidden="true">
    <g mask={`url(#${mask})`}>{children}</g>
  </svg>
);

export const Bone = ({ to, label, testId }) => {
  const nav = useNavigate();
  const id = useId().replace(/:/g, "");
  const mask = `bm${id}`;
  const wrap = useRef(null);
  const [bit, setBit] = useState(false);
  const set = (rx, ry, hx, hy) => {
    const s = wrap.current.style;
    s.setProperty("--rx", `${rx}deg`); s.setProperty("--ry", `${ry}deg`);
    s.setProperty("--hx", `${hx}%`); s.setProperty("--hy", `${hy}%`);
  };
  const onMove = (e) => {
    if (e.pointerType !== "mouse" || reducedMotion()) return;
    const r = wrap.current.getBoundingClientRect(), x = (e.clientX - r.left) / r.width - .5, y = (e.clientY - r.top) / r.height - .5;
    set((-y * 20).toFixed(2), (x * 28).toFixed(2), (25 - x * 20).toFixed(1), (20 - y * 20).toFixed(1));
  };
  const onLeave = () => set(0, 0, 25, 20);
  const go = () => {
    if (bit) return;
    if (reducedMotion()) { nav(to); return; }
    setBit(true);
    setTimeout(() => nav(to), 250);
  };
  return (
    <button type="button" className={`bone${bit ? " is-bit" : ""}`} data-testid={testId} onClick={go}
      onPointerMove={onMove} onPointerLeave={onLeave}
      onTouchStart={() => { if (!reducedMotion()) { wrap.current.classList.add("is-press"); set(6, 8, 30, 22); } }}
      onTouchEnd={() => { wrap.current.classList.remove("is-press"); onLeave(); }} onTouchCancel={() => { wrap.current.classList.remove("is-press"); onLeave(); }}>
      <span className="bone-drop">
        <span className="bone-shadow" aria-hidden="true" />
        <span className="bone-persp" ref={wrap}>
          <span className="bone-squash">
            <span className="bone-3d">
              {Array.from({ length: DEPTH }, (_, i) => (
                <Layer key={i} mask={mask} z={-(DEPTH - i)}><Shape fill="#A85E45" /></Layer>
              ))}
              <svg className="bone-face" viewBox="0 0 300 104" aria-hidden="true">
                <defs>
                  <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="300" height="104">
                    <rect width="300" height="104" fill="#fff" />
                    {bit && BITE.map(([cx, cy], i) => <circle key={i} cx={cx} cy={cy} r="10" fill="#000" />)}
                  </mask>
                </defs>
                <g mask={`url(#${mask})`}>
                  <Shape fill="#D27E60" />
                </g>
              </svg>
              <span className="bone-light" aria-hidden="true" />
              <span className="bone-text">{label}</span>
            </span>
          </span>
        </span>
      </span>
    </button>
  );
};
