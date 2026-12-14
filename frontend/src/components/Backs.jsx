import { useEffect, useRef, useState } from "react";

const Pic = ({ name }) => (
  <picture data-testid={`back-${name}`}>
    <source media="(max-width: 767px)" srcSet={`/art/${name}-m.webp`} />
    <img src={`/art/${name}.webp`} alt="" className="absolute inset-0 w-full h-full object-cover" />
  </picture>
);

// a pet that sits exactly on a top edge; e = how far down the image the edge line is (0..1)
export const Ledge = ({ art, e, className = "" }) => (
  <img data-testid={art} src={`/art/${art}.webp`} alt="" aria-hidden="true" draggable="false" className={`ledge ${className}`} style={{ "--e": e }} />
);

// background image that is only fetched when its section comes near the screen
export const LazyBg = ({ src, size, testId }) => {
  const ref = useRef(null);
  const [on, setOn] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(([x]) => { if (x.isIntersecting) { setOn(true); io.disconnect(); } }, { rootMargin: "600px" });
    io.observe(ref.current);
    return () => io.disconnect();
  }, []);
  return <div ref={ref} data-testid={testId} aria-hidden="true" className="absolute inset-0 pointer-events-none" style={{ backgroundImage: on ? `url(${src})` : undefined, backgroundSize: size }} />;
};

const BLOBS = [["#9C6B45", "M-5 -5H38C42 12 30 24 18 26 8 28 2 40-5 38Z"], ["#BE9A78", "M-5 34C8 30 20 36 24 50 28 66 14 78-5 76Z"], ["#E3BE93", "M36-5H78C80 14 66 26 52 22 42 19 36 8 36-5Z"],
  ["#BE9A78", "M30 40C40 30 62 32 70 46 76 60 60 74 44 70 32 66 24 52 30 40Z"], ["#9C6B45", "M105 18C90 16 78 28 80 44 82 58 94 64 105 60Z"], ["#BE9A78", "M105 66C92 66 72 74 70 90 69 98 72 105 72 105H105Z"],
  ["#E3BE93", "M-5 82C10 78 30 82 36 94 38 100 36 105 36 105H-5Z"], ["#9C6B45", "M40 105C40 92 54 84 64 90 70 94 70 105 70 105Z"]];
const WAVES = ["M-2 60C20 52 30 70 50 62S80 50 102 58", "M30-2C34 20 60 24 66 40S60 80 76 102"];
// two trails (left/top and right/bottom), each two cubic curves, in % of the page
const TRAILS = {
  desk: [[[[4, 102], [16, 74], [1, 46], [12, 17]], [[12, 17], [17, 6], [32, 14], [50, 11]]], [[[97, 14], [84, 32], [99, 56], [88, 78]], [[88, 78], [82, 93], [66, 89], [50, 96]]]],
  phone: [[[[3, 104], [10, 80], [0, 50], [6, 22]], [[6, 22], [10, 8], [40, 11], [70, 9.5]]], [[[97, 16], [89, 36], [100, 60], [93, 82]], [[93, 82], [86, 97], [60, 93], [36, 98]]]],
};
const at = (p, t, i) => { const u = 1 - t; return u * u * u * p[0][i] + 3 * u * u * t * p[1][i] + 3 * u * t * t * p[2][i] + t * t * t * p[3][i]; };
const d = (seg) => `M${seg[0]}C${seg.slice(1).join(" ")}`;

// profile creation: warm blobs, cream wavy lines, paw prints walking along them in pairs
const BlobTrail = () => {
  const [box, setBox] = useState([window.innerWidth, window.innerHeight]);
  useEffect(() => { const on = () => setBox([window.innerWidth, window.innerHeight]); window.addEventListener("resize", on); return () => window.removeEventListener("resize", on); }, []);
  const [w, h] = box;
  const trails = TRAILS[w < 768 ? "phone" : "desk"];
  const paws = [];
  trails.forEach((trail, ti) => trail.forEach((seg, si) => {
    const len = Math.hypot((seg[3][0] - seg[0][0]) * w, (seg[3][1] - seg[0][1]) * h) / 100;
    const n = Math.max(3, Math.round(len / 62));
    for (let k = 0; k < n; k += 1) {
      const t = (k + 0.5) / n;
      const x = at(seg, t, 0) * w / 100, y = at(seg, t, 1) * h / 100;
      const dx = (at(seg, t + 0.01, 0) - at(seg, t - 0.01, 0)) * w, dy = (at(seg, t + 0.01, 1) - at(seg, t - 0.01, 1)) * h;
      const a = Math.atan2(dy, dx), side = k % 2 ? 13 : -13, s = k % 2 ? 34 : 29;
      paws.push(<img key={`${ti}-${si}-${k}`} src="/art/prop-paw-stamp.png" alt="" style={{ position: "absolute", left: x - Math.sin(a) * side - s / 2, top: y + Math.cos(a) * side - s / 2, width: s, height: s, objectFit: "contain", opacity: 0.85, transform: `rotate(${(a * 180) / Math.PI + 90}deg)` }} />);
    }
  }));
  return (
    <div data-testid="back-blobs" className="absolute inset-0 overflow-hidden" style={{ backgroundColor: "#E9D3BC" }}>
      <svg viewBox="0 0 100 100" preserveAspectRatio="none" className="absolute inset-0 w-full h-full">
        {BLOBS.map(([c, p]) => <path key={p} d={p} fill={c} />)}
        {[...WAVES, ...trails.flat().map(d)].map((p) => <path key={p} d={p} fill="none" stroke="#FFF3E3" strokeWidth="3" strokeLinecap="round" vectorEffect="non-scaling-stroke" />)}
      </svg>
      <div data-testid="paw-trails">{paws}</div>
    </div>
  );
};

// the page background, picked by Frame from the route
export const SceneBack = ({ kind, soft = false }) => {
  if (kind === "garden") return <Pic name="scene-garden-wall" />;
  if (kind === "pond") return <Pic name="bg-pond" />;
  if (kind === "blobs") return <BlobTrail />;
  if (kind === "quiet") return <div data-testid="back-quiet" className="absolute inset-0" style={{ backgroundColor: "#F8F2E7" }}><div className="absolute inset-0" style={{ backgroundImage: "url(/art/pattern-lineart.webp)", backgroundSize: "560px 560px", opacity: 0.05 }} /></div>;
  if (kind === "beans") return <div data-testid="back-beans" className="absolute inset-0" style={{ backgroundColor: "#FFFAF8" }}><div className="pat-beans absolute inset-0" style={{ opacity: soft ? 0.35 : 1 }} /></div>;
  if (kind === "lineart") return <div data-testid="back-lineart" className="absolute inset-0" style={{ backgroundColor: "#F7EDE8", backgroundImage: "url(/art/pattern-lineart.webp)", backgroundSize: "560px 560px" }} />;
  if (kind === "sage") return <div className="absolute inset-0" style={{ backgroundColor: "var(--sage)" }}><div data-testid="page-wallpaper" className="wallpaper" style={{ backgroundImage: "url(/art/wallpaper-doodles.png)" }} /></div>;
  return null;
};
