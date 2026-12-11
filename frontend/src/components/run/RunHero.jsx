import { useEffect, useMemo, useRef } from "react";
import { Paw } from "../Doodles";
import { EMERGENT_URL, ev } from "../../lib/api";
import { createRun, INTRO_SEEN } from "./engine";
import { holdToasts } from "../../lib/toast";
import { useActivePet } from "../../lib/session";
import { StickerCta } from "./StickerCta";
import { StickerNav } from "./StickerNav";
import "./run.css";

const LETTERS = ["s", "n", "i", "f", "f", "r"];

const Word = () => (
  <h1 className="rh-h1" aria-label="sniffr" data-testid="rh-wordmark">
    <button type="button" className="rh-word" data-rh="word" data-testid="rh-replay-btn" aria-label="replay the sniffr run">
      {LETTERS.map((c, i) => (
        <span key={i} data-rh-l data-testid={`rh-letter-${i}`} aria-hidden="true" className={`rh-l${i === 3 || i === 4 ? " rh-tail" : ""}`} style={{ opacity: 0 }}>
          <span className={`rh-glyph${i === 2 ? " rh-glyph-i" : ""}`}>{c}</span>
          {i === 2 && (
            <span className="rh-paw" data-rh="paw" data-testid="rh-paw-dot" style={{ opacity: 0 }}>
              <Paw size="100%" />
            </span>
          )}
        </span>
      ))}
    </button>
  </h1>
);

const Clip = ({ name, ...p }) => (
  <video className="rh-vid" muted playsInline disablePictureInPicture {...p}>
    <source src={`/hero/${name}.mp4`} type="video/mp4" />
    <source src={`/hero/${name}.webm`} type="video/webm" />
  </video>
);

const Media = ({ reduced }) => (
  <div className="rh-media" aria-hidden="true">
    <picture>
      <source srcSet="/hero/plate.webp" type="image/webp" />
      <img className="rh-plate" src="/hero/plate.jpg" alt="" data-testid="rh-plate" />
    </picture>
    {!reduced && <Clip name="run" className="rh-vid is-on" data-rh="run" data-testid="rh-run-video" preload="auto" />}
    {!reduced && [1, 2, 3].map((n) => <Clip key={n} name={`play-${n}`} data-rh="play" data-testid={`rh-play-video-${n}`} preload="none" />)}
    <div className="rh-dusk" />
  </div>
);

const Debug = () => (
  <div className="rh-debug" data-testid="rh-debug">
    <i className="rh-dbg-line" data-rh="dbg-line" />
    <i className="rh-dbg-mid" />
    {LETTERS.map((_, i) => <span key={i} className="rh-dbg-tick" data-rh="dbg-tick" data-testid={`rh-debug-tick-${i}`} />)}
    <div className="rh-dbg-panel">
      <pre data-rh="dbg-txt" data-testid="rh-debug-text" />
      <button type="button" data-rh="dbg-speed" data-testid="rh-debug-speed">speed 1×</button>
    </div>
  </div>
);

export const RunHero = () => {
  const root = useRef(null);
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const debug = useMemo(() => new URLSearchParams(window.location.search).get("debug") === "1", []);
  const me = useActivePet();
  useEffect(() => {
    let seen = reduced;
    try { seen = seen || sessionStorage.getItem(INTRO_SEEN) === "1"; } catch { /* private mode */ }
    if (!seen) holdToasts(true);
    const release = setTimeout(() => holdToasts(false), 20000);
    const off = createRun(root.current, { reduced, debug, onReady: () => holdToasts(false) });
    return () => { clearTimeout(release); holdToasts(false); off(); };
  }, [reduced, debug]);
  const down = () => document.getElementById("landing-near-you-anchor")?.scrollIntoView({ behavior: "smooth" });
  return (
    <section ref={root} className="rh" data-testid="rh-hero" data-reduced={reduced ? "true" : "false"} aria-label="sniffr">
      <Media reduced={reduced} />
      <Word />
      <div className="rh-ctas" data-testid="rh-ctas">
        <StickerCta to={me ? `/pet/${me.id}` : "/create"} label={["make my", "pet's profile"]} art="/stickers/sticker-bone-dog.png" kind="bone" testId="rh-cta-create" />
        <StickerCta to="/swipe" label={["find pets", "near me"]} art="/stickers/sticker-fish-cat.png" kind="fish" testId="rh-cta-near" />
      </div>
      <div className="rh-nav"><StickerNav /></div>
      {debug && !reduced && <Debug />}
      <button type="button" data-testid="rh-scroll-cue" aria-label="scroll down to the rest of the page" className="rh-cue" onClick={down}><span aria-hidden="true">↓</span></button>
      <a data-testid="rh-emergent-link" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="rh-emergent">made with emergent ↗</a>
    </section>
  );
};
