import { useEffect, useState } from "react";
import { ThemeToggle } from "../components/ThemeToggle";
import { useNavigate } from "react-router-dom";
import { motion, LayoutGroup } from "framer-motion";
import Frame, { WordmarkText } from "../components/Frame";
import { Intro, shouldPlayIntro } from "../components/Intro";
import { Meadow } from "../components/park/Meadow";
import { NearRow, HowSniffr, WorldPeek, ShareExample, PageFooter } from "../components/park/ParkSections";
import { prefetchDeck, getActivePet, ev } from "../lib/api";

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
              <div className="-mx-5 md:-mx-12 mt-3 lg:mt-4 lg:mx-[calc(50%-50vw)]">
                <Meadow />
              </div>
              <div id="landing-near-you-anchor" />
              <NearRow />
              <HowSniffr />
              <WorldPeek />
              <ShareExample />
              <PageFooter />
            </>
          )}
        </div>
      </Frame>
      {intro && <Intro onDone={() => setIntro(false)} />}
    </LayoutGroup>
  );
}
