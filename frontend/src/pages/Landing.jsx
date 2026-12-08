import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import Frame from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { Arrow, Burst, Heart, Paw, Squiggle } from "../components/Doodles";
import { prefetchDeck, getActivePet, ev } from "../lib/api";

const U = (id) => `https://images.unsplash.com/photo-${id}?w=500&q=80&auto=format&fit=crop`;
const COLLAGE = [
  { id: "l1", name: "Biscuit", photo_url: U("1591160690555-5debfba289f0"), r: -7, cls: "left-2 top-6", s: 136 },
  { id: "l2", name: "Mochi", photo_url: U("1536589961747-e239b2abbec2"), r: 6, cls: "right-1 top-0", s: 128 },
  { id: "l3", name: "Iggy", photo_url: U("1651777000971-42922a2e12ad"), r: -3, cls: "left-[30%] top-[108px]", s: 118 },
];

export default function Landing() {
  const nav = useNavigate();
  const me = getActivePet();
  useEffect(() => { prefetchDeck(); ev("landing_visit"); }, []);
  return (
    <Frame nav={false}>
      <div data-testid="landing-screen-container" className="relative min-h-full px-6 pt-6 pb-6 flex flex-col">
        <div className="flex items-center justify-between rise">
          <div className="f-display text-[44px] lowercase flex items-center gap-1">sniffr<Paw size={30} className="text-[var(--tomato)] -rotate-12" /></div>
          <span className="f-mono text-[10px] border-[1.5px] border-[var(--ink)] rounded-full px-2 py-0.5 rotate-3">est. today</span>
        </div>
        <div className="relative h-[236px] mt-2">
          <Burst size={64} className="absolute right-[38%] top-0 text-[var(--lime)] rotate-12" />
          {COLLAGE.map((p, i) => (
            <div key={p.id} className={`absolute ${p.cls}`} style={{ animationDelay: `${i * 120}ms` }}>
              <Sticker pet={p} size={p.s} rotate={p.r} />
            </div>
          ))}
          <Heart size={30} filled className="absolute right-6 bottom-6 text-[var(--tomato)] wiggle" />
          <div className="absolute left-0 bottom-0 f-marker text-[15px] rotate-[-6deg] text-[var(--cobalt)]">that one weird lizard<Arrow size={40} className="inline -mt-4 rotate-[-30deg]" /></div>
        </div>
        <h1 data-testid="landing-hero-tagline" className="f-display text-[38px] mt-3 rise" style={{ animationDelay: "120ms" }}>
          swipe right on <span className="f-serif font-normal text-[var(--tomato)]">good boys</span>{" "}
          <span className="text-[24px] leading-tight block mt-2 font-extrabold tracking-tight">(and girls, and <span className="hl">that one weird lizard</span>)</span>
        </h1>
        <Squiggle size={110} className="text-[var(--cobalt)] mt-3" />
        <p className="f-mono text-[11px] text-[var(--muted)] mt-2">dating profiles, written by your pet. matches judged by ai.</p>
        <div className="mt-auto pt-4 flex flex-col gap-3 rise" style={{ animationDelay: "240ms" }}>
          <button data-testid="landing-cta-create-profile" onClick={() => nav(me ? `/pet/${me.id}` : "/create")} className="btn btn-red w-full text-lg">
            {me ? `${me.name}'s profile` : "make my pet's profile"}
          </button>
          <button data-testid="landing-cta-quick-swipe" onClick={() => nav("/swipe")} className="btn btn-paper w-full text-lg">just let me swipe</button>
        </div>
      </div>
    </Frame>
  );
}
