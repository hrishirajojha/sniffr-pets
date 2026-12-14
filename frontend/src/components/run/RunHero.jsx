import { useEffect, useMemo, useRef } from "react";
import { Paw } from "../Doodles";
import { EMERGENT_URL, ev } from "../../lib/api";
import { createRun, INTRO_SEEN, clipSrc } from "./engine";
import { holdToasts } from "../../lib/toast";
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

const Media = ({ reduced }) => (
  <div className="rh-media" aria-hidden="true">
    <picture>
      <source srcSet="/hero/plate.webp" type="image/webp" />
      <img className="rh-plate" src="/hero/plate.jpg" alt="" data-testid="rh-plate" />
    </picture>
    {!reduced && <video className="rh-vid is-on" loop muted playsInline disablePictureInPicture preload="auto" src={clipSrc("loop")} data-rh="loop" data-testid="rh-loop-video" />}
    {!reduced && <video className="rh-vid rh-intro is-on" muted playsInline autoPlay disablePictureInPicture preload="auto" src={clipSrc("intro")} data-rh="run" data-testid="rh-run-video" />}
    <div className="rh-dusk" />
    <div className="rh-shade" data-testid="rh-shade" />
  </div>
);

export const RunHero = () => {
  const root = useRef(null);
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  useEffect(() => {
    let seen = reduced;
    try { seen = seen || sessionStorage.getItem(INTRO_SEEN) === "1"; } catch { /* private mode */ }
    if (!seen) holdToasts(true);
    const release = setTimeout(() => holdToasts(false), 20000);
    const off = createRun(root.current, { reduced, onReady: () => holdToasts(false) });
    return () => { clearTimeout(release); holdToasts(false); off(); };
  }, [reduced]);
  const down = () => document.getElementById("landing-near-you-anchor")?.scrollIntoView({ behavior: "smooth" });
  return (
    <section ref={root} className="rh" data-testid="rh-hero" data-reduced={reduced ? "true" : "false"} aria-label="sniffr">
      <Media reduced={reduced} />
      <Word />
      <div className="rh-ctas" data-testid="rh-ctas">
        <StickerCta to="/my-pet" label={["make my", "pet's profile"]} art="/stickers/sticker-bone-dog.png" kind="bone" testId="rh-cta-create" />
        <StickerCta to="/swipe" label={["find pets", "near me"]} art="/stickers/sticker-fish-cat.png" kind="fish" testId="rh-cta-near" />
      </div>
      <div className="rh-nav"><StickerNav /></div>
      <button type="button" data-testid="rh-scroll-cue" aria-label="scroll down to the rest of the page" className="rh-cue" onClick={down}><span aria-hidden="true">↓</span></button>
      <a data-testid="rh-emergent-link" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="rh-emergent">made with emergent ↗</a>
    </section>
  );
};
