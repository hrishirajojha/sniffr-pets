import { useEffect, useState } from "react";
import { ThemeToggle } from "../components/ThemeToggle";
import { useNavigate } from "react-router-dom";
import { motion, LayoutGroup } from "framer-motion";
import Frame, { WordmarkText } from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { Heart, Paw, Star } from "../components/Doodles";
import { Intro, shouldPlayIntro } from "../components/Intro";
import { prefetchDeck, getActivePet, ev } from "../lib/api";

const U = (id) => `https://images.unsplash.com/photo-${id}?w=500&q=80&auto=format&fit=crop`;
const CLUSTER = [
  { id: "l1", name: "Biscuit", photo_url: U("1591160690555-5debfba289f0"), r: -7, cls: "left-0 top-4", s: 132, dur: "3.1s" },
  { id: "l2", name: "Mochi", photo_url: U("1536589961747-e239b2abbec2"), r: 6, cls: "right-0 top-0", s: 124, dur: "3.8s" },
  { id: "l3", name: "Iggy", photo_url: U("1651777000971-42922a2e12ad"), r: -3, cls: "left-[26%] top-[118px]", s: 112, dur: "4.4s" },
  { id: "l4", name: "Kevin", photo_url: U("1578507065211-1c4e99a5fd24"), r: 9, cls: "right-[4%] top-[150px]", s: 84, dur: "3.5s" },
];
const HOW = [
  ["make a profile", "upload a photo. we cut your pet into a sticker and write their bio.", "var(--peach)"],
  ["swipe as your pet", "sniff, pass or send a super treat.", "var(--butter)"],
  ["match & chat", "when both humans sniff, you can talk. or let the pets do it.", "var(--mint)"],
  ["share the report", "zoomies sync, nap compatibility, one red flag.", "var(--sky)"],
];
const pop = (i) => ({ initial: { opacity: 0, scale: 0.8, y: 24 }, animate: { opacity: 1, scale: 1, y: 0 }, transition: { type: "spring", stiffness: 320, damping: 18, delay: 0.1 + i * 0.08 } });

export default function Landing() {
  const nav = useNavigate();
  const me = getActivePet();
  const [intro, setIntro] = useState(shouldPlayIntro);
  useEffect(() => { prefetchDeck(); ev("landing_visit"); }, []);
  const how = () => document.getElementById("how-it-works")?.scrollIntoView({ behavior: "smooth" });
  return (
    <LayoutGroup>
      <Frame wide toggle={false}>
        <div data-testid="landing-screen-container" className="relative min-h-full w-full max-w-[1280px] mx-auto px-5 md:px-12 pt-4 lg:pt-6 pb-6 flex flex-col">
          <header className="flex items-center justify-between">
            {!intro ? <motion.div className="lg:invisible" layoutId="sniffr-wordmark" transition={{ type: "spring", stiffness: 320, damping: 26 }}><WordmarkText className="text-[38px] lg:text-[46px]" /></motion.div> : <span className="h-[42px]" />}
            <div className="flex items-center gap-1.5">
              <span className="lg:hidden"><ThemeToggle /></span>
              <button data-testid="landing-how-link" onClick={how} className="min-h-[44px] px-2 text-[13px] font-extrabold text-[var(--text-muted)]">how it works</button>
              <button data-testid="landing-start-swiping" onClick={() => nav("/swipe")} className="pill min-h-[44px] text-[13px] bg-[var(--peach)]">start swiping</button>
            </div>
          </header>
          {!intro && (
            <>
              <div className="lg:grid lg:grid-cols-2 lg:items-center lg:gap-16 lg:min-h-[640px]">
              <motion.div {...pop(0)} className="relative h-[250px] mt-3 lg:order-2 lg:h-[480px] lg:scale-[1.55] lg:origin-center xl:scale-[1.7]">
                {CLUSTER.map((p, i) => (
                  <div key={p.id} className={`absolute ${p.cls} bob`} style={{ animationDuration: p.dur, animationDelay: `${i * -0.7}s` }}>
                    <Sticker pet={p} size={p.s} rotate={p.r} />
                  </div>
                ))}
                <motion.div className="absolute left-[38%] top-[56px] z-10" initial={{ scale: 0 }} animate={{ scale: [0, 1.2, 1] }} transition={{ delay: 0.6, duration: 0.5 }}>
                  <div className="relative flex items-center justify-center" data-testid="landing-match-bubble">
                    <Heart size={82} filled className="text-[var(--accent)] drop-shadow-[0_6px_10px_rgba(59,42,37,.18)]" />
                    <span className="absolute f-display text-[17px] text-[var(--text)] -mt-1">87%</span>
                  </div>
                </motion.div>
                <Star size={22} filled className="absolute left-[8%] bottom-2 text-[#F4C64E] bob" />
                <Paw size={20} className="absolute right-[40%] bottom-0 text-[var(--accent)] opacity-70 -rotate-12" />
              </motion.div>
              <div className="lg:order-1">
              <motion.h1 {...pop(1)} data-testid="landing-hero-tagline" className="f-display f-hero text-[44px] md:text-[64px] lg:text-[86px] mt-2">
                swipe right on <span className="hl">good boys</span>
              </motion.h1>
              <motion.p {...pop(2)} className="f-marker text-[24px] lg:text-[34px] text-[var(--text-muted)] mt-1 lg:mt-3 leading-tight">(and girls, and that one weird lizard)</motion.p>
              <motion.div {...pop(3)} className="mt-6 lg:mt-10 flex flex-col md:flex-row gap-3.5 md:max-w-[560px]">
                <button data-testid="landing-cta-create-profile" onClick={() => nav(me ? `/pet/${me.id}` : "/create")} className="btn btn-red w-full text-lg">
                  {me ? `${me.name}'s profile` : "make my pet's profile"}
                </button>
                <button data-testid="landing-cta-quick-swipe" onClick={() => nav("/swipe")} className="btn btn-paper w-full text-lg">just let me swipe</button>
              </motion.div>
              </div>
              </div>
              <section id="how-it-works" data-testid="landing-how-it-works" className="mt-10 lg:mt-16 pb-6">
                <h2 className="f-display f-hero text-[28px] lg:text-[44px]">how it works</h2>
                <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 lg:gap-6 mt-3 lg:mt-6">
                  {HOW.map(([t, d, c], i) => (
                    <motion.div key={t} initial={{ opacity: 0, scale: 0.85 }} whileInView={{ opacity: 1, scale: 1 }} viewport={{ once: true }}
                      transition={{ type: "spring", stiffness: 320, damping: 18, delay: i * 0.06 }} className="card-paper p-4 lg:p-7 lg:hover:-rotate-1 transition-transform">
                      <span className="w-9 h-9 rounded-full flex items-center justify-center f-display text-lg" style={{ background: c }}>{i + 1}</span>
                      <div className="f-display text-[17px] mt-2 leading-tight">{t}</div>
                      <p className="text-[12.5px] text-[var(--text-muted)] mt-1 leading-snug">{d}</p>
                    </motion.div>
                  ))}
                </div>
              </section>
            </>
          )}
        </div>
      </Frame>
      {intro && <Intro onDone={() => setIntro(false)} />}
    </LayoutGroup>
  );
}
