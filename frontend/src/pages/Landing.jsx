import { useEffect, useState } from "react";
import { ThemeToggle } from "../components/ThemeToggle";
import { useNavigate } from "react-router-dom";
import { motion, LayoutGroup } from "framer-motion";
import Frame, { WordmarkText } from "../components/Frame";
import { Intro, shouldPlayIntro } from "../components/Intro";
import { Hero } from "../components/Hero";
import { prefetchDeck, getActivePet, ev } from "../lib/api";

const HOW = [
  ["make a profile", "upload a photo. we cut your pet into a sticker and write their bio.", "var(--peach)"],
  ["swipe as your pet", "sniff, pass or send a super treat.", "var(--butter)"],
  ["match & chat", "when both humans sniff, you can talk. or let the pets do it.", "var(--mint)"],
  ["share the report", "zoomies sync, nap compatibility, one red flag.", "var(--sky)"],
];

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
              <div className="-mx-5 md:-mx-12 mt-3 lg:mt-4 lg:mx-[calc(50%-50vw+0px)] lg:w-auto">
                <Hero me={me} />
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
