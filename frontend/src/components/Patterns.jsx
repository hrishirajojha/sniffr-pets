import { useLayoutEffect, useRef, useState } from "react";
import "./art.css";

const R = (i, m = 1) => (Math.abs(Math.sin(i * 12.9898) * 43758.5453) % 1) * m;
const PAW = "M16 17c-5 0-8.5 3.6-8.5 7.2 0 3 2.6 4.2 5 3.4 1.5-.5 2.2-.9 3.5-.9s2 .4 3.5.9c2.4.8 5-.4 5-3.4 0-3.6-3.5-7.2-8.5-7.2zM7.5 9.5a3 3.6 0 1 0 .01 0zM13 5a3 3.6 0 1 0 .01 0zM19 5a3 3.6 0 1 0 .01 0zM24.5 9.5a3 3.6 0 1 0 .01 0z";

// 7b: kraft panel with a border of small dark-brown paw prints
export const KraftCard = ({ children, className = "", testId }) => {
  const ref = useRef(null);
  const [box, setBox] = useState(null);
  useLayoutEffect(() => {
    const el = ref.current;
    const ro = new ResizeObserver(() => setBox({ w: el.offsetWidth + 18, h: el.offsetHeight + 18 }));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const paws = [];
  if (box) {
    const per = 2 * (box.w + box.h), n = Math.floor(per / 34);
    for (let i = 0; i < n; i += 1) {
      let d = (i / n) * per + R(i + 3, 10), x, y, rot;
      const s = 17 + R(i + 1, 11), off = R(i + 9, 9);
      if (d < box.w) { x = d; y = off; rot = 180; } else if ((d -= box.w) < box.h) { x = box.w - off - s; y = d; rot = -90; }
      else if ((d -= box.h) < box.w) { x = box.w - d; y = box.h - off - s; rot = 0; } else { x = off; y = box.h - (d - box.w); rot = 90; }
      paws.push(<svg key={i} viewBox="0 0 32 32" width={s} height={s} style={{ left: Math.min(x, box.w - s), top: Math.min(y, box.h - s), transform: `rotate(${rot + R(i + 5, 50) - 25}deg)`, opacity: 0.82 + R(i, 0.18) }}><path d={PAW} /></svg>);
    }
  }
  return (
    <div ref={ref} data-testid={testId} className={`kraft-card ${className}`}>
      <div className="kraft-bigs" aria-hidden="true">
        {[[6, 8, 150, -18], [60, 4, 190, 14], [22, 50, 210, 8], [68, 56, 160, -24]].map(([l, t, s, r], i) => (
          <img key={i} src="/art/prop-paw-stamp.png" alt="" className="kraft-big" style={{ left: `${l}%`, top: `${t}%`, width: s, transform: `rotate(${r}deg)` }} />
        ))}
      </div>
      <div className="kraft-paws" aria-hidden="true">{paws}</div>
      <div className="kraft-body">{children}</div>
    </div>
  );
};

const strip = (side, h) => {
  const base = { position: "absolute", display: "flex", justifyContent: "space-around", alignItems: "flex-end", height: h };
  if (side === "bottom") return { ...base, left: 0, right: 0, bottom: 0 };
  if (side === "top") return { ...base, left: 0, right: 0, top: 0, transform: "rotate(180deg)" };
  return { ...base, left: 0, top: 0, width: "100cqh", transformOrigin: "top left", transform: "rotate(90deg) translateY(-100%)" };
};
const Edge = ({ side, h, children }) => {
  const row = <div style={strip(side === "right" ? "left" : side, h)}>{children}</div>;
  return side === "right" ? <div style={{ position: "absolute", inset: 0, transform: "scaleX(-1)" }}>{row}</div> : row;
};

const F = (n) => `/art/${n}.png`;
const PETS = {
  top: ["face-dog-05", "face-cat-03", "face-dog-01", "face-dog-08", "face-cat-01", "face-dog-04"],
  bottom: ["face-dog-03", "critter-golden-sitting", "face-cat-02", "face-dog-06", "critter-tabby-cat-sitting", "face-dog-07"],
  left: ["face-dog-02", "face-cat-04", "critter-corgi-lying", "face-dog-06"],
  right: ["critter-husky-peek", "face-dog-01", "face-cat-01", "critter-poodle-sitting"],
};
const BITS = [["prop-bone", 13, 16, 30], ["prop-heart", 22, 78, -10], ["prop-paw-stamp", 84, 20, 18], ["prop-bone", 80, 74, -24], ["prop-heart", 91, 46, 8], ["prop-paw-stamp", 9, 52, -16], ["prop-heart", 50, 9, 0], ["prop-paw-stamp", 44, 90, 12]];

// 7c: pets peeking in from all four edges, the middle stays clear
export const EdgePets = ({ size = 150, className = "", clear = false, top }) => (
  <div data-testid="pattern-edge-pets" className={`edge-pets ${className}`} style={{ containerType: "size", top }} aria-hidden="true">
    {BITS.filter(([, x, y]) => !clear || y < 70 || x < 20 || x > 80).map(([a, x, y, r], i) => <img key={i} src={F(a)} alt="" style={{ left: `${x}%`, top: `${y}%`, width: a === "prop-bone" ? 44 : 22, opacity: a === "prop-paw-stamp" ? 0.35 : 0.9, transform: `rotate(${r}deg)` }} />)}
    {Object.entries(PETS).filter(([side]) => !(clear && side === "top" && window.innerWidth >= 1024)).map(([side, list]) => (
      <Edge key={side} side={side} h={size}>
        {clear && side === "bottom" && <span style={{ order: 1, flex: "0 0 60%" }} />}
        {(clear && side === "bottom" ? list.slice(0, 2) : list).map((n, i) => <img key={n + i} src={F(n)} alt="" className={clear && side !== "top" ? "hidden lg:block" : i > 2 ? "hidden md:block" : ""} style={{ order: clear && side === "bottom" && i > 0 ? 2 : 0, maxWidth: clear && side === "bottom" ? "18cqw" : undefined, objectFit: "contain", position: "static", height: size, width: "auto", marginBottom: -size * 0.32, transform: `rotate(${R(i + side.length, 16) - 8}deg)` }} />)}
      </Edge>
    ))}
  </div>
);

// 7d: paws reaching in from all four edges (sits on a --blush screen)
export const PawsReach = ({ size = 170, sides = ["top", "bottom", "left", "right"] }) => (
  <div data-testid="pattern-paws-reach" className="paws-reach" style={{ containerType: "size" }} aria-hidden="true">
    {sides.map((side, s) => (
      <Edge key={side} side={side} h={size}>
        {Array.from({ length: side === "top" || side === "bottom" ? 9 : 7 }).map((_, i) => (
          <img key={i} src={F(`paw-reach-0${((i * 3 + s * 2) % 8) + 1}`)} alt="" className={i > 4 ? "hidden md:block" : ""} style={{ height: size * (0.82 + R(i + s * 7, 0.3)), width: "auto", margin: "0 -6px", marginBottom: -size * 0.12 }} />
        ))}
      </Edge>
    ))}
  </div>
);
