import { useEffect, useState } from "react";
import { LayoutGroup } from "framer-motion";
import Frame from "../components/Frame";
import { Intro, shouldPlayIntro } from "../components/Intro";
import { Meadow } from "../components/park/Meadow";
import { NearRow, HowSniffr, WorldPeek, ShareExample, PageFooter } from "../components/park/ParkSections";
import { prefetchDeck, getActivePet, ev } from "../lib/api";

export default function Landing() {
  const me = getActivePet();
  const [intro, setIntro] = useState(shouldPlayIntro);
  useEffect(() => { prefetchDeck(); ev("landing_visit"); }, []);
  return (
    <LayoutGroup>
      <Frame wide immersive>
        <div data-testid="landing-screen-container" className="relative min-h-full w-full max-w-[1280px] mx-auto px-5 md:px-12 pb-24 lg:pb-6 flex flex-col">
          {!intro && (
            <>
              <div className="-mx-5 md:-mx-12 lg:mx-[calc(50%-50vw)]">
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
