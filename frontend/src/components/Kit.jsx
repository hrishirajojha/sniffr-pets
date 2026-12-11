export const Kicker = ({ children, className = "", ...p }) => <p className={`kicker ${className}`} {...p}>{children}</p>;

export const Tag = ({ on = false, children, className = "", ...p }) => {
  const El = p.onClick ? "button" : "span";
  return <El type={p.onClick ? "button" : undefined} aria-pressed={p.onClick ? on : undefined} className={`tag ${on ? "tag-on" : ""} ${className}`} {...p}>{children}</El>;
};

// the little pet that peeks over a screen's one primary button
export const Peek = ({ pet }) => <img className="btn-peek" data-testid="btn-peek" src={`/art/peek-${pet}.png`} alt="" aria-hidden="true" draggable="false" />;

export const EmptyState = ({ art = "critter-white-cat-sleeping", line, action, onAction, testId = "empty-state", peek = null }) => (
  <div data-testid={testId} className="flex flex-col items-center text-center gap-5 py-10 px-4">
    <img src={`/art/${art}.png`} alt="" className="w-[160px] h-[160px] object-contain" />
    <p className="f-display text-[24px] leading-[1.15] max-w-[420px]">{line}</p>
    {action && <button type="button" data-testid={`${testId}-action`} onClick={onAction} className={peek ? "btn btn-red" : "btn"}>{peek && <Peek pet={peek} />}{action}</button>}
  </div>
);

export const Loading = ({ className = "" }) => (
  <div data-testid="loading" role="status" className={`inline-flex items-center gap-2 text-[16px] text-[var(--ink-2)] ${className}`}>
    <img src="/art/prop-ball.png" alt="" className="w-7 h-7 object-contain" />fetching…
  </div>
);

export const StepProgress = ({ step, total = 6 }) => (
  <div data-testid="step-progress" role="img" aria-label={`step ${step} of ${total}`} className="flex items-center justify-center gap-3">
    {Array.from({ length: total }).map((_, i) => (
      <img key={i} src="/art/prop-paw-stamp.png" alt="" className="w-8 h-8 object-contain" style={{ opacity: i < step ? 1 : 0.2 }} />
    ))}
  </div>
);
