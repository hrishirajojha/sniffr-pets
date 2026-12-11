const PAL = {
  gold: { coat: "#D9A25F", shade: "#B9834A", light: "#EFC98F", paw: "#E3B273", pawFar: "#B9834A", muzzle: "#E6B877", ear: "#C08A4C", tip: null, ruff: null },
  collie: { coat: "#2B2826", shade: "#1B1918", light: "#FBF6EA", paw: "#FBF6EA", pawFar: "#D9D3C5", muzzle: "#FBF6EA", ear: "#1B1918", tip: "#FBF6EA", ruff: "#FBF6EA" },
};

const Leg = ({ k, x, y, w, len, c, paw }) => (
  <g data-j={`${k}u`}>
    <rect x={x - w / 2} y={y - w / 2} width={w} height={22 + w} rx={w / 2} fill={c} />
    <g data-j={`${k}l`}>
      <rect x={x - 4.5} y={y + 17} width={9} height={len} rx={4.5} fill={c} />
      <rect x={x - 4.5} y={y + 8 + len} width={9} height={9} rx={4.5} fill={paw} />
      <ellipse cx={x + 2} cy={y + 17 + len} rx={7.5} ry={4.5} fill={paw} />
    </g>
  </g>
);

// side view, facing right; every moving part is its own group (data-j) driven by engine.js
export const Dog = ({ kind, id }) => {
  const p = PAL[kind];
  return (
    <div className="rh-dog" data-rh={id}>
      <svg viewBox="0 0 200 140" width="200" height="140" aria-hidden="true">
        <g className="rh-dog-hit" data-dog={id} data-testid={`rh-${id}`}>
          <g data-j="body">
            <g data-j="tail">
              <path d="M54 50C40 43 22 45 8 54C20 57 31 62 41 67C48 66 54 61 54 50Z" fill={p.coat} />
              {p.tip && <path d="M24 47C17 48 12 51 8 54C14 56 20 58 26 60C23 56 22 51 24 47Z" fill={p.tip} />}
            </g>
            <Leg k="b2" x={66} y={68} w={15} len={31} c={p.shade} paw={p.pawFar} />
            <Leg k="f2" x={120} y={72} w={12} len={27.5} c={p.shade} paw={p.pawFar} />
            <path d="M46 60C46 46 66 42 92 43C114 43 132 48 132 63C132 79 120 85 106 83C90 81 72 78 58 76C50 74 46 68 46 60Z" fill={p.coat} />
            <path d="M131 58C134 70 128 83 113 84C105 84 101 79 105 73C114 73 124 67 131 58Z" fill={p.light} />
            <Leg k="b1" x={62} y={68} w={16} len={31} c={p.coat} paw={p.paw} />
            <Leg k="f1" x={116} y={72} w={12} len={27.5} c={p.coat} paw={p.paw} />
            <g data-j="head">
              <line x1="120" y1="60" x2="138" y2="42" stroke={p.coat} strokeWidth="22" strokeLinecap="round" />
              {p.ruff && <line x1="122" y1="64" x2="128" y2="58" stroke={p.ruff} strokeWidth="20" strokeLinecap="round" />}
              <circle cx="140" cy="40" r="13.5" fill={p.coat} />
              <rect x="143" y="38" width="25" height="14" rx="7" fill={p.muzzle} />
              <ellipse cx="166.5" cy="42" rx="3.4" ry="2.8" fill="#1A1614" />
              <circle cx="146" cy="36.5" r="2.4" fill="#141110" />
              <circle cx="146.8" cy="35.7" r=".8" fill="#fff" />
              <g data-j="ear"><path d="M130 28C137 25 143 29 142 36C141 45 135 51 130 51C126 45 126 34 130 28Z" fill={p.ear} /></g>
            </g>
          </g>
        </g>
      </svg>
    </div>
  );
};
