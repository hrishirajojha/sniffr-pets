import { useMemo } from "react";
import { useWidth } from "../Frame";

const TREES = [[40, 120, 110], [190, 90, 80], [330, 130, 125], [500, 95, 85], [640, 115, 105], [800, 85, 75], [930, 135, 120], [1090, 100, 90], [1230, 120, 115], [1380, 95, 85], [1500, 120, 100]];
const hash = (i, k) => (((i + 1) * 9301 * k + 49297) % 233280) / 233280;

export const Backdrop = () => (
  <div className="rh-scene" aria-hidden="true">
    <div className="rh-trees" data-rh="trees">
      <svg viewBox="0 0 1440 260" preserveAspectRatio="xMidYMax slice">
        {TREES.map(([x, rx, ry]) => <ellipse key={x} cx={x} cy={270 - ry * .7} rx={rx} ry={ry} />)}
      </svg>
    </div>
    <div className="rh-hill" data-rh="hill">
      <svg viewBox="0 0 1440 120" preserveAspectRatio="none">
        <path d="M-40 70C200 14 420 4 640 34C820 58 1000 26 1200 18C1320 14 1410 30 1480 44V120H-40Z" />
      </svg>
    </div>
    <div className="rh-ground" />
  </div>
);

export const Blades = () => {
  const w = useWidth();
  const list = useMemo(() => Array.from({ length: Math.ceil(w / 17) }, (_, i) => ({
    left: `${((i + hash(i, 3) * .7) / Math.ceil(w / 17)) * 100}%`, "--k": .55 + hash(i, 7) * .45, "--d": `${3 + hash(i, 11)}s`, "--dl": `${-hash(i, 13) * 4}s`,
  })), [w]);
  return (
    <div className="rh-blades" data-rh="blades" aria-hidden="true">
      {list.map((st, i) => <i key={i} className={`rh-blade b${i % 3}`} style={st} />)}
    </div>
  );
};
