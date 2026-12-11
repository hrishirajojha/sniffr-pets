import { useEffect } from "react";
import Frame from "../components/Frame";
import { RunHero } from "../components/run/RunHero";
import { HomeSections } from "../components/home/HomeSections";
import { prefetchDeck, ev } from "../lib/api";

export default function Landing() {
  useEffect(() => { prefetchDeck(); ev("landing_visit"); }, []);
  return (
    <Frame wide immersive>
      <div data-testid="landing-screen-container" className="relative w-full">
        <RunHero />
        <div id="landing-near-you-anchor" />
        <HomeSections />
      </div>
    </Frame>
  );
}
