import { useEffect, useMemo, useRef } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Paw } from "../Doodles";
import { EMERGENT_URL, ev } from "../../lib/api";
import { createRun } from "./engine";
import { useNearCount } from "./useNearCount";
import { Dog } from "./Dog";
import { Backdrop, Blades } from "./Scenery";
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
  useEffect(() => createRun(root.current, { reduced }), [reduced]);
  const down = () => document.getElementById("landing-near-you-anchor")?.scrollIntoView({ behavior: "smooth" });
  return (
    <section ref={root} className="rh" data-testid="rh-hero" data-reduced={reduced ? "true" : "false"} aria-label="sniffr">
      <Backdrop />
      <Word />
      <Blades />
      <div className="rh-dogs" aria-hidden="true">
        <Dog kind="gold" id="dog-a" />
        <Dog kind="collie" id="dog-b" />
        <svg className="rh-fx"><line data-rh="stick" stroke="#7A5A3A" strokeWidth="7" strokeLinecap="round" /></svg>
        {Array.from({ length: 40 }, (_, i) => <i key={i} className="rh-bit" style={{ background: BIT[i % 5], width: 3 + (i % 4), height: 3 + ((i * 3) % 4) }} />)}
        <span className="rh-woof" data-testid="rh-woof-a"><b>woof!</b></span>
        <span className="rh-woof" data-testid="rh-woof-b"><b>woof!</b></span>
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
      <button type="button" data-testid="rh-scroll-cue" aria-label="scroll down to the rest of the page" className="rh-cue" onClick={down}><span aria-hidden="true">↓</span></button>
      <a data-testid="rh-emergent-link" href={EMERGENT_URL} target="_blank" rel="noopener noreferrer" onClick={() => ev("emergent_clicked")} className="rh-emergent">made with emergent ↗</a>
      <div className="rh-grain" aria-hidden="true" />
    </section>
  );
};
