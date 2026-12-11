import { useEffect } from "react";
import { LayoutGroup } from "framer-motion";
import Frame from "../components/Frame";
import { Playground, ModePill } from "../components/play/Playground";
import { Bento, HowStrip, MiniFooter, BelowDeco } from "../components/park/Bento";
import { prefetchDeck, getActivePet, ev } from "../lib/api";

export default function Landing() {
  const me = getActivePet();
  useEffect(() => { prefetchDeck(); ev("landing_visit"); }, []);
  return (
    <LayoutGroup>
      <Frame wide immersive navExtra={<ModePill />}>
        <div data-testid="landing-screen-container" className="relative min-h-full w-full max-w-[1280px] mx-auto px-5 md:px-12 flex flex-col">
              <div className="-mx-5 md:-mx-12 lg:mx-[calc(50%-50vw)]">
                <Playground />
              </div>
              <div id="landing-near-you-anchor" />
              <div data-testid="landing-below" className="relative pb-24 lg:pb-6">
                <BelowDeco />
                <div className="relative z-[1]"><Bento /><HowStrip /><MiniFooter /></div>
              </div>
        </div>
      </Frame>
    </LayoutGroup>
  );
}
