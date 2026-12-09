const P = (n) => `/park/${n}.webp`;
const box = (x, base, w, h) => ({ position: "absolute", left: x - w / 2, top: base - h, width: w, height: h });
const STARS = Array.from({ length: 26 }, (_, i) => ({ l: (i * 37.7) % 100, t: (i * 23.3) % 40, d: (i % 7) * 0.5 }));
const FLIES = Array.from({ length: 12 }, (_, i) => ({ l: 4 + ((i * 41) % 92), t: 60 + ((i * 17) % 30), d: i * 0.8 }));
const CLOUDS = [[4, 0.3, 0, 90], [14, 0.22, -38, 120], [9, 0.17, -75, 150]];
const GRASS = Array.from({ length: 46 }, (_, i) => ({ l: (i * 2.2 + ((i * 7) % 5) * 0.3), h: 14 + ((i * 13) % 12), d: (i % 9) * 0.35 }));

const Prop = ({ src, x, base, w, h, testId, className = "" }) => (
  <img data-testid={testId} src={P(src)} alt="" draggable={false} className={`pk-prop ${className}`} style={box(x, base, w, h)} />
);

export const ParkScene = ({ L }) => (
  <div className="absolute inset-0 overflow-hidden pointer-events-none" aria-hidden="true">
    <img src={P("park_bg_day")} alt="" className="park-bg park-day-only" />
    <img src={P("park_bg_night")} alt="" className="park-bg park-night-only" />
    <div className="park-day-only">
      <span className="park-sun" style={{ left: L.mobile ? "2%" : "6%", top: L.mobile ? "1%" : "4%" }} />
      <div className="park-rays" />
      {CLOUDS.map(([t, w, d, dur], i) => (
        <img key={i} src={P("prop_cloud")} alt="" className="park-cloud" style={{ top: `${t}%`, width: L.W * w * (L.mobile ? 1.6 : 1), animationDelay: `${d}s`, animationDuration: `${dur}s` }} />
      ))}
    </div>
    <div className="park-night-only">
      <span data-testid="park-moon" className="scene-moon" style={{ right: L.mobile ? "8%" : "10%", top: L.mobile ? "2%" : "6%" }} />
      {STARS.map((s, i) => <span key={i} className="tw-star" style={{ left: `${s.l}%`, top: `${s.t}%`, animationDelay: `${s.d}s` }} />)}
    </div>
    <div className="pk-props">
      {L.extraTrees.map((t, i) => <Prop key={i} src="prop_bush" x={t.x} base={t.base} w={t.h * 1.05} h={t.h} testId={`park-bush-${i}`} />)}
      <img data-testid="park-pond" src={P("prop_pond")} alt="" className="pk-prop" style={{ position: "absolute", left: L.pond.x - L.pond.rx, top: L.pond.y - L.pond.rx / 2.24, width: L.pond.rx * 2, height: (L.pond.rx * 2) / 2.24 }} />
      <Prop src="prop_bench" x={L.bench.x} base={L.bench.base} w={L.bench.h * 1.47} h={L.bench.h} testId="park-bench" />
      <span className="pk-glow" style={{ left: L.lamp.x - L.lamp.h * 0.4, top: L.lamp.base - L.lamp.h * 1.28, width: L.lamp.h * 0.8, height: L.lamp.h * 0.8 }} />
      <Prop src="prop_lamp" x={L.lamp.x} base={L.lamp.base} w={L.lamp.h * 0.22} h={L.lamp.h} testId="park-lamp" />
      <Prop src="prop_tree" x={L.tree.x} base={L.tree.base} w={L.tree.h * 0.714} h={L.tree.h} testId="park-tree" className="pk-sway" />
      <Prop src="prop_hydrant" x={L.hydrant.x} base={L.hydrant.base} w={L.hydrant.h * 0.58} h={L.hydrant.h} testId="park-hydrant" />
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
