import { useState } from "react";
import "./art.css";
import { normCrop } from "../lib/crop";
import { imgSrc, thumbSrc, hashNum } from "../lib/api";

const poly = (nx, ny, amp, f, a = 0.04) => {
  const pts = [];
  const edge = (n, map) => { for (let i = 0; i < n * 8; i += 1) { const t = i / (n * 8); pts.push(map(t, amp * f(t * n))); } };
  edge(nx, (t, o) => [a + t * (1 - 2 * a), a - o]);
  edge(ny, (t, o) => [1 - a + o, a + t * (1 - 2 * a)]);
  edge(nx, (t, o) => [1 - a - t * (1 - 2 * a), 1 - a + o]);
  edge(ny, (t, o) => [a - o, 1 - a - t * (1 - 2 * a)]);
  return `polygon(${pts.map(([x, y]) => `${(x * 100).toFixed(2)}% ${(y * 100).toFixed(2)}%`).join(",")})`;
};
const bump = (u) => Math.abs(Math.sin(Math.PI * u));
const WAVY = poly(3, 4, 0.022, (u) => Math.sin(Math.PI * 2 * u), 0.03);
const SCALLOP = poly(7, 9, 0.034, bump);
const CLOUD = poly(4, 5, 0.04, bump, 0.045);
const WAVETOP = (() => { const p = []; for (let i = 0; i <= 40; i += 1) p.push(`${(i * 2.5).toFixed(1)}% ${(3 + 2.4 * Math.sin((i / 40) * Math.PI * 6)).toFixed(2)}%`); return `polygon(${p.join(",")},100% 100%,0 100%)`; })();

const C = (art, w, pos, rot = 0, main = false) => ({ art, w, pos, rot, main });
export const THEMES = [
  { key: "blush", name: "Blush", color: "var(--blush)", inner: "double",
    art: [C("prop-bone", 30, { right: 3, top: 9.5 }, -4), C("critter-dachshund-peek", 30, { right: 3, top: -1.5 }, 0, true), C("critter-tabby-cat-sitting", 22, { left: -2, bottom: -1 }), C("prop-heart", 8, { left: 20, bottom: 3 }, -10), C("prop-bowl", 19, { right: 2, bottom: 1 })] },
  { key: "peach", name: "Peach", color: "var(--peach)", inner: "wavy", clip: WAVY,
    art: [C("critter-golden-in-box", 30, { right: -3, bottom: -1 }, 0, true), C("critter-cat-party-hat", 24, { left: -2, bottom: -1 })] },
  { key: "mauve", name: "Mauve notebook", color: "var(--mauve)", inner: "spiral",
    art: [C("critter-corgi-lying", 36, { left: 5, top: 0 }, 0, true), C("prop-ball", 12, { right: 3, bottom: 2 })] },
  { key: "taupe", name: "Taupe scallop", color: "var(--taupe)", inner: "scallop", clip: SCALLOP,
    art: [C("critter-pug-standing", 22, { right: -4, bottom: 2 }, 0, true), C("prop-heart", 6.5, { right: 17, bottom: 9 }, 12), C("prop-heart", 4.5, { right: 12, bottom: 16 }, -8), C("prop-sausage-toy", 24, { left: -2, top: 0 }, -14)] },
  { key: "lavender", name: "Lavender lined", color: "var(--lavender)", inner: "holes",
    art: [C("critter-beagle-lying", 38, { right: 5, top: 1 }, 0, true), C("critter-calico-cat-peek", 26, { left: 12, bottom: 0 }), C("prop-gift", 16, { right: 3, bottom: 1 })] },
  { key: "butter", name: "Butter", color: "var(--butter)", inner: "outline",
    art: [C("critter-husky-peek", 30, { left: 9, top: 1 }, 0, true), C("prop-donut-float", 18, { right: 22, bottom: 0.5 }), C("critter-black-cat-loaf", 25, { right: -3, bottom: -0.5 })] },
  { key: "sage", name: "Sage garden", color: "var(--sage)", inner: "garden",
    art: [C("prop-kennel", 25, { left: -2, bottom: -1 }), C("critter-indie-dog-lying", 33, { right: -2, bottom: -1 }, 0, true), C("critter-bunny-sitting", 15, { right: 6, top: 0 })] },
  { key: "mint", name: "Mint cloud", color: "var(--mint)", inner: "cloud", clip: CLOUD,
    art: [C("critter-white-cat-sleeping", 32, { left: 22, top: 2.5 }, 0, true), C("prop-frisbee", 15, { right: 27, bottom: 2 }), C("critter-poodle-sitting", 22, { right: -2, bottom: -1 })], bubble: true },
  { key: "periwinkle", name: "Periwinkle", color: "var(--periwinkle)", inner: "soft",
    art: [C("prop-balloon", 11, { left: 4, bottom: 2 }, -6), C("critter-hamster-in-pot", 19, { left: 30, bottom: -1 }), C("critter-parrot", 19, { right: -4, bottom: -1 }, 0, true)] },
];
export const themeOf = (pet) => { const f = Number(pet?.frame); return f >= 1 && f <= 9 ? f : (hashNum(pet?.id || pet?.name || "x") % 9) + 1; };
export const themeColor = (n) => THEMES[(n || 1) - 1].color;

const DOODLES = [["prop-paw-stamp", 6, 5, -20], ["prop-bone", 44, 3, 14], ["prop-paw-stamp", 88, 26, 24], ["prop-bone", 2, 52, -30], ["prop-paw-stamp", 90, 62, -12], ["prop-paw-stamp", 30, 93, 18], ["prop-bone", 62, 94, -8]];
const SIZES = { xl: 420, lg: 340, md: 220, sm: 96 };
const pct = (pos) => Object.fromEntries(Object.entries(pos).map(([k, v]) => [k, `${v}%`]));

// the one place a pet photo is drawn: same crop in every frame, size and share card
export const CropImg = ({ src, crop, alt = "", lazy }) => {
  const c = normCrop(crop);
  const [ar, setAr] = useState(null);
  const rot = c.rotation % 180 !== 0;
  return (
    <div className="pf-crop" style={{ "--ar": ar ? (rot ? 1 / ar : ar) : 1, "--z": c.zoom, "--fx": c.focalX, "--fy": c.focalY, visibility: ar ? "visible" : "hidden" }}>
      <img key={src} src={src} alt={alt} draggable={false} crossOrigin="anonymous" loading={lazy ? "lazy" : undefined} decoding="async" width="400" height="400" onLoad={(e) => setAr(e.target.naturalWidth / e.target.naturalHeight)}
        style={{ width: rot ? "var(--bh)" : "var(--bw)", height: rot ? "var(--bw)" : "var(--bh)", transform: `translate(-50%, -50%) rotate(${c.rotation}deg)` }} />
    </div>
  );
};

export const PetFrame = ({ pet, photo, crop, overlay, theme, size = "md", className = "", testId, alt, style }) => {
  const n = theme || themeOf(pet);
  const t = THEMES[n - 1];
  const sm = size === "sm";
  const src = photo ?? (pet?.photo_url ? (size === "xl" ? imgSrc(pet.photo_url) : thumbSrc(pet.photo_url)) : null);
  const art = sm ? t.art.filter((a) => a.main) : t.art;
  return (
    <div data-testid={testId} data-theme-key={t.key} data-size={size} className={`pf pf-${size} ${className}`} style={{ "--pf-w": `${SIZES[size]}px`, "--pf-c": t.color, ...style }}>
      <div className={`pf-page ${["spiral", "holes", "garden"].includes(t.inner) ? "pf-lined" : ""}`}>
        {!sm && DOODLES.map(([a, x, y, r], i) => <img key={i} src={`/art/${a}.png`} alt="" className="pf-doodle" style={{ left: `${x}%`, top: `${y}%`, transform: `rotate(${r}deg)` }} />)}
        <div className={`pf-inner pf-in-${t.inner}`} style={t.inner === "garden" ? { clipPath: WAVETOP } : undefined}>
          <div className="pf-photo" style={t.clip ? { clipPath: t.clip } : undefined}>
            {src ? <CropImg src={src} crop={crop ?? pet?.crop} alt={alt ?? pet?.name ?? ""} lazy={size !== "xl" && !photo} /> : <span className="pf-empty" />}
            {overlay}
          </div>
        </div>
        {t.bubble && !sm && <span className="pf-bubble" aria-hidden="true"><img src="/art/prop-bone.png" alt="" /></span>}
        {art.map((a, i) => <img key={i} src={`/art/${a.art}.png`} alt="" aria-hidden="true" draggable={false} className="pf-art" style={{ ...(sm ? { width: "36%", right: "-7%", top: "-9%" } : { width: `${a.w}%`, ...pct(a.pos) }), transform: a.rot ? `rotate(${a.rot}deg)` : undefined }} />)}
      </div>
    </div>
  );
};
