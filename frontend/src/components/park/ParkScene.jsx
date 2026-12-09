const P = (n) => `/park/${n}.webp`;
const box = (x, base, w, h) => ({ position: "absolute", left: x - w / 2, top: base - h, width: w, height: h });
const FLIES = Array.from({ length: 10 }, (_, i) => ({ l: 4 + ((i * 41) % 92), t: 62 + ((i * 17) % 28), d: i * 0.8 }));
const GRASS = Array.from({ length: 40 }, (_, i) => ({ l: i * 2.5 + ((i * 7) % 5) * 0.3, h: 12 + ((i * 13) % 12), d: (i % 9) * 0.35 }));

const Prop = ({ src, x, base, w, h, testId, className = "" }) => (
  <img data-testid={testId} src={P(src)} alt="" draggable={false} className={`pk-prop ${className}`} style={box(x, base, w, h)} />
);

const Hills = ({ L }) => (
  <svg className="absolute left-0 w-full" style={{ top: L.gTop - L.H * 0.12, height: L.H - L.gTop + L.H * 0.12 }} viewBox="0 0 1000 300" preserveAspectRatio="none">
    <defs>
      <filter id="wc-edge" x="-5%" y="-20%" width="110%" height="140%">
        <feTurbulence type="fractalNoise" baseFrequency=".02 .09" numOctaves="3" seed="7" />
        <feDisplacementMap in="SourceGraphic" scale="14" />
        <feGaussianBlur stdDeviation="1.2" />
      </filter>
      <linearGradient id="wc-h1" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="wc-h1a" /><stop offset="1" className="wc-h1b" /></linearGradient>
      <linearGradient id="wc-h2" x1="0" y1="0" x2="0" y2="1"><stop offset="0" className="wc-h2a" /><stop offset="1" className="wc-h2b" /></linearGradient>
    </defs>
    <g filter="url(#wc-edge)">
      <path d="M-20 70Q160 0 360 52T720 34T1020 60V320H-20z" fill="url(#wc-h1)" opacity=".85" />
      <path d="M-20 118Q250 40 520 96T1020 84V320H-20z" fill="url(#wc-h2)" />
    </g>
    {[[90, 190], [230, 240], [350, 160], [600, 220], [740, 270], [880, 190], [960, 250], [470, 280]].map(([x, y], i) => (
      <g key={i} className="pk-flower"><circle cx={x} cy={y} r="4.5" /><circle cx={x + 7} cy={y + 3} r="3.5" /><circle cx={x + 3} cy={y + 1} r="1.6" fill="#FFF3C9" /></g>
    ))}
  </svg>
);

export const ParkScene = ({ L }) => (
  <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
    <div className="park-day-only"><span className="park-sun" style={{ left: L.mobile ? "4%" : "8%", top: L.mobile ? "2%" : "10%" }} /></div>
    <Hills L={L} />
    <div className="pk-props">
      {L.extraTrees.map((t, i) => <Prop key={i} src="wc_bush" x={t.x} base={t.base} w={t.h * 1.1} h={t.h} testId={`park-bush-${i}`} />)}
      <Prop src="wc_bench" x={L.bench.x} base={L.bench.base} w={L.bench.h * 1.51} h={L.bench.h} testId="park-bench" />
      <Prop src="wc_tree" x={L.tree.x} base={L.tree.base} w={L.tree.h * 0.83} h={L.tree.h} testId="park-tree" className="pk-sway" />
    </div>
    <div className="park-night-only">
      {FLIES.map((s, i) => <span key={i} className="firefly" style={{ left: `${s.l}%`, top: `${s.t}%`, animationDelay: `-${s.d}s` }} />)}
    </div>
  </div>
);

export const ParkGrass = () => (
  <div className="park-grass-front" aria-hidden="true">
    {GRASS.map((g, i) => <span key={i} style={{ left: `${g.l}%`, height: g.h, animationDelay: `-${g.d}s` }} />)}
  </div>
);
