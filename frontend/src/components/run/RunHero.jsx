import { useEffect, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Paw } from "../Doodles";
import { EMERGENT_URL, ev } from "../../lib/api";
import { createRun } from "./engine";
import { useNearCount } from "./useNearCount";
import "./run.css";

const LETTERS = ["s", "n", "ı", "f", "f", "r"];
const BIT = ["#5D7E40", "#86A862", "#6E8F4E", "#6B4F33", "#8A6A45"];

const Word = () => (
  <h1 className="rh-h1" aria-label="sniffr" data-testid="rh-wordmark">
    <button type="button" className="rh-word" data-rh="word" data-testid="rh-replay-btn" aria-label="replay the sniffr run">
      {LETTERS.map((c, i) => (
        <span key={i} data-rh-l data-testid={`rh-letter-${i}`} aria-hidden="true" className="rh-l" style={{ opacity: 0 }}>
          {c}{i === 2 && <span className="rh-paw" data-rh="paw" data-testid="rh-paw-dot" style={{ opacity: 0 }}><Paw size="100%" /></span>}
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
    <i className="rh-dbg-base" />
    {LETTERS.map((_, i) => <span key={i} className="rh-dbg-tick" data-rh="dbg-tick" data-testid={`rh-debug-tick-${i}`} />)}
    <div className="rh-dbg-panel">
      <pre data-rh="dbg-txt" data-testid="rh-debug-text" />
      <button type="button" data-rh="dbg-speed" data-testid="rh-debug-speed">speed 1×</button>
    </div>
  </div>
);

const NearCard = ({ near }) => (
  <Link to="/swipe" className="rh-near" data-testid="rh-near-card" onClick={() => ev("hero_near_card")}>
    <span className="rh-near-k">near you</span>
    <span key={near ? "n" : "f"} className="rh-near-t rh-swap" data-testid="rh-near-count">{near ? `${near} pets near you` : "pets nearby"}</span>
    <span className="rh-near-s" data-testid="rh-near-sub">{near ? "within 3 km · tap to say hi" : "see who's around · tap to explore"}</span>
  </Link>
);

export const RunHero = () => {
  const nav = useNavigate();
  const root = useRef(null);
  const near = useNearCount();
  const reduced = useMemo(() => window.matchMedia("(prefers-reduced-motion: reduce)").matches, []);
  const debug = useMemo(() => new URLSearchParams(window.location.search).get("debug") === "1", []);
  useEffect(() => createRun(root.current, { reduced, debug }), [reduced, debug]);
  const down = () => document.getElementById("landing-near-you-anchor")?.scrollIntoView({ behavior: "smooth" });
  return (
    <section ref={root} className="rh" data-testid="rh-hero" data-reduced={reduced ? "true" : "false"} aria-label="sniffr">
      <Media reduced={reduced} />
      <div className="rh-scrim" aria-hidden="true" />
      <Word />
      <div className="rh-fx" aria-hidden="true">
        {Array.from({ length: 40 }, (_, i) => <i key={i} className="rh-bit" style={{ background: BIT[i % 5], width: 3 + (i % 4), height: 3 + ((i * 3) % 4) }} />)}
      </div>
      <div className="rh-copy" data-testid="rh-copy">
        <div className="rh-text rh-fade" style={{ "--i": 0 }}>
          <h2 className="rh-headline" data-testid="rh-headline">the happiest corner of the internet</h2>
          <p className="rh-sub">swipe, match and plan playdates for your pet.</p>
        </div>
        <div className="rh-ctas rh-fade" style={{ "--i": 1 }}>
          <button type="button" data-testid="rh-cta-create" onClick={() => nav("/create")} className="rh-btn rh-btn-coral">make my pet's profile</button>
          <button type="button" data-testid="rh-cta-near" onClick={() => nav("/swipe")} className="rh-btn rh-btn-cream">find pets near me</button>
        </div>
        <div className="rh-side rh-fade" style={{ "--i": 2 }}><NearCard near={near} /></div>
      </div>
      {debug && !reduced && <Debug />}
      <button type="button" data-testid="rh-scroll-cue" aria-label="scroll down to the rest of the page" className="rh-cue" onClick={down}><span aria-hidden="true">↓</span></button>
      <a data-testid="rh-emergent-link" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="rh-emergent">made with emergent ↗</a>
    </section>
  );
};
