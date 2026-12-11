import { useRef } from "react";
import { useNavigate } from "react-router-dom";

const CRUMB = ["#C89A5E", "#B5844B", "#D8B27A", "#A87542"];
const reducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

const burst = (host, n, spread, dur) => {
  for (let i = 0; i < n; i++) {
    const c = document.createElement("i");
    c.className = "bisc-crumb";
    const s = 3 + Math.random() * 4;
    Object.assign(c.style, { width: `${s}px`, height: `${s * (.6 + Math.random() * .5)}px`, background: CRUMB[i % 4], borderRadius: `${40 + Math.random() * 30}% ${30 + Math.random() * 40}%` });
    host.appendChild(c);
    const vx = (Math.random() * 1.4 - .2) * spread, vy = -(40 + Math.random() * 90), g = 520, rot = Math.random() * 540 - 270;
    const frames = [0, .2, .4, .6, .8, 1].map((k) => {
      const t = k * dur / 1000;
      return { transform: `translate(${(vx * t).toFixed(1)}px, ${(vy * t + .5 * g * t * t).toFixed(1)}px) rotate(${(rot * k).toFixed(0)}deg)`, opacity: k > .7 ? 1 - (k - .7) / .3 : 1 };
    });
    c.animate(frames, { duration: dur, easing: "linear" }).onfinish = () => c.remove();
  }
};

export const Biscuit = ({ to, label, tone, testId }) => {
  const nav = useNavigate();
  const ref = useRef(null);
  const busy = useRef(false);
  const go = () => {
    if (busy.current) return;
    if (reducedMotion()) { nav(to); return; }
    busy.current = true;
    ref.current.classList.add("is-bit");
    burst(ref.current.querySelector(".bisc-bite-at"), 7, 120, 500);
    setTimeout(() => nav(to), 340);
  };
  return (
    <button ref={ref} type="button" className={`bisc bisc-${tone}`} data-testid={testId} onClick={go}>
      <span className="bisc-drop">
        <span className="bisc-body">
          <picture aria-hidden="true">
            <source srcSet={`/hero/biscuit-${tone}.webp`} type="image/webp" />
            <img className="bisc-img" src={`/hero/biscuit-${tone}.png`} alt="" draggable="false" />
          </picture>
          <span className="bisc-text">{label}</span>
          <span className="bisc-bite-at" aria-hidden="true" />
        </span>
        <span className="bisc-land" aria-hidden="true"><i /><i /><i /></span>
      </span>
    </button>
  );
};
