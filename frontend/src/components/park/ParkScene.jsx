const box = (x, base, w, h) => ({ position: "absolute", left: x - w / 2, top: base - h, width: w, height: h });
const STARS = Array.from({ length: 34 }, (_, i) => ({ l: (i * 37.7) % 100, t: (i * 23.3) % 52, d: (i % 7) * 0.5 }));
const FLIES = Array.from({ length: 9 }, (_, i) => ({ l: 6 + ((i * 41) % 88), t: 62 + ((i * 17) % 26), d: i * 0.9 }));
const CLOUDS = [[9, 46, 0], [20, 64, -22], [32, 52, -40]];

const Tree = ({ x, base, h, testId }) => (
  <svg data-testid={testId} viewBox="0 0 70 100" style={box(x, base, h * 0.7, h)} aria-hidden="true">
    <ellipse cx="35" cy="98" rx="22" ry="3" className="pk-shade" />
    <path d="M31 100V44c0-3 8-3 8 0v56z" className="pk-trunk" />
    <path d="M33 60L13 54" className="pk-branch" strokeWidth="4.5" strokeLinecap="round" />
    <circle cx="35" cy="28" r="24" className="pk-leaf" /><circle cx="19" cy="38" r="15" className="pk-leaf" /><circle cx="51" cy="38" r="15" className="pk-leaf" />
    <circle cx="28" cy="20" r="9" className="pk-leaf-hi" />
  </svg>
);

const Bench = ({ x, base, h }) => (
  <svg data-testid="park-bench" viewBox="0 0 110 50" style={box(x, base, h * 2.2, h)} aria-hidden="true">
    <ellipse cx="55" cy="48" rx="50" ry="3" className="pk-shade" />
    <rect x="10" y="4" width="90" height="6" rx="3" className="pk-wood" /><rect x="10" y="13" width="90" height="6" rx="3" className="pk-wood" />
    <rect x="4" y="24" width="102" height="7" rx="3.5" className="pk-wood" />
    <path d="M16 31v17M94 31v17M20 10v14M90 10v14" className="pk-iron" strokeWidth="4" strokeLinecap="round" />
  </svg>
);

const Lamp = ({ x, base, h }) => (
  <>
    <span className="pk-glow" style={{ left: x - h * 0.35, top: base - h - h * 0.25, width: h * 0.7, height: h * 0.7 }} aria-hidden="true" />
    <svg data-testid="park-lamp" viewBox="0 0 22 100" style={box(x, base, h * 0.22, h)} aria-hidden="true">
      <path d="M10 14h2v86h-2z" className="pk-pole" /><path d="M7 100h8" className="pk-iron" strokeWidth="3" strokeLinecap="round" />
      <path d="M3 3h16l-2 11H5z" className="pk-lantern" /><path d="M2 2.5h18" className="pk-iron" strokeWidth="2.5" strokeLinecap="round" />
    </svg>
  </>
);

const Hydrant = ({ x, base, h }) => (
  <svg data-testid="park-hydrant" viewBox="0 0 30 50" style={box(x, base, h * 0.6, h)} aria-hidden="true">
    <ellipse cx="15" cy="48" rx="12" ry="2.5" className="pk-shade" />
    <path d="M7 48V18c0-6 16-6 16 0v30z" fill="#FF8A73" /><rect x="3" y="24" width="24" height="6" rx="3" fill="#E86F58" />
    <rect x="5" y="14" width="20" height="5" rx="2.5" fill="#E86F58" /><circle cx="15" cy="10" r="4" fill="#FF8A73" />
  </svg>
);

export const ParkScene = ({ L }) => (
  <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
    <div className="park-sky absolute inset-0" />
    <div className="park-day">
      <span className="park-sun" style={{ left: L.mobile ? "6%" : "7%", top: L.mobile ? "3%" : "8%" }} />
      {CLOUDS.map(([t, w, d], i) => (
        <svg key={i} className="park-cloud" viewBox="0 0 120 50" style={{ top: `${t}%`, width: w * (L.mobile ? 1.2 : 2.2), animationDelay: `${d}s`, animationDuration: `${70 + i * 18}s` }}>
          <path d="M20 44c-11 0-16-12-7-18 0-10 13-14 20-7 5-11 24-11 28 1 9-4 20 3 17 12 9 1 11 12 2 12z" fill="#fff" />
        </svg>
      ))}
    </div>
    <div className="park-night">
      <span className="scene-moon" style={{ right: L.mobile ? "6%" : "9%", top: L.mobile ? "3%" : "7%" }} />
      {STARS.map((s, i) => <span key={i} className="tw-star" style={{ left: `${s.l}%`, top: `${s.t}%`, animationDelay: `${s.d}s` }} />)}
      {FLIES.map((s, i) => <span key={i} className="firefly" style={{ left: `${s.l}%`, top: `${s.t}%`, animationDelay: `-${s.d}s` }} />)}
    </div>
    <svg className="absolute left-0 w-full" style={{ top: L.gTop - L.H * 0.1, height: L.H - L.gTop + L.H * 0.1 }} viewBox="0 0 1000 300" preserveAspectRatio="none">
      <path d="M0 80Q180 0 390 64T780 44T1000 70V300H0z" className="pk-hill-back" />
      <path d="M0 116Q260 46 530 98T1000 86V300H0z" className="pk-hill" />
      {[[80, 170], [210, 230], [330, 150], [610, 210], [720, 260], [880, 180], [960, 240]].map(([x, y], i) => (
        <g key={i} className="pk-flower"><circle cx={x} cy={y} r="5" /><circle cx={x} cy={y} r="2" fill="#FFE9A8" /></g>
      ))}
    </svg>
    <div className="pk-pond absolute" style={{ left: L.pond.x - L.pond.rx, top: L.pond.y - L.pond.ry, width: L.pond.rx * 2, height: L.pond.ry * 2 }} />
    {L.extraTrees.map((t, i) => <Tree key={i} {...t} testId={`park-tree-small-${i}`} />)}
    <Bench {...L.bench} />
    <Lamp {...L.lamp} />
    <Tree {...L.tree} testId="park-tree" />
    <Hydrant {...L.hydrant} />
  </div>
);
