export const ScoreRing = ({ value = 0, size = 200, testId, label = "compatible" }) => {
  const r = 46, c = 2 * Math.PI * r, v = Math.max(0, Math.min(100, value));
  return (
    <div data-testid={testId} className="relative inline-flex items-center justify-center" style={{ width: size, height: size }} role="img" aria-label={`${v}% ${label}`}>
      <svg viewBox="0 0 100 100" className="absolute inset-0 -rotate-90" aria-hidden="true">
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--hair)" strokeWidth="3" />
        <circle cx="50" cy="50" r={r} fill="none" stroke="var(--accent)" strokeWidth="3" strokeLinecap="round" strokeDasharray={c} strokeDashoffset={c * (1 - v / 100)} className="score-ring-arc" />
      </svg>
      <div className="text-center">
        <div className="f-display tabular-nums leading-none" style={{ fontSize: size * 0.28 }}>{v}<span style={{ fontSize: size * 0.12 }}>%</span></div>
        <div className="text-[12px] font-medium text-[var(--text-muted)] mt-1">{label}</div>
      </div>
    </div>
  );
};
