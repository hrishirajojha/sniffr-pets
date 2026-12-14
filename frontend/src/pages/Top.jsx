import { Link } from "react-router-dom";
import Frame from "../components/Frame";
import { Leaderboard } from "../components/Leaderboard";

export default function Top() {
  return (
    <Frame wide>
      <div data-testid="top-page" className="wrap pt-10 pb-10 lg:py-4 lg:h-full"><div className="paper-panel p-5 md:p-10 lg:p-6 lg:h-full lg:flex lg:flex-col">
        <div className="lg:flex lg:items-end lg:justify-between gap-6 shrink-0">
          <div><p className="kicker">The top 10 · last 7 days · ranked by sniffs and super treats</p><h1 className="t-h1 mt-2">Most <em>sniffed</em> this week</h1></div>
          <Link to="/swipe?view=cards" data-testid="top-keep-sniffing" className="btn btn-red mt-5 lg:mt-0 shrink-0">keep sniffing</Link>
        </div>
        <Leaderboard />
      </div></div>
    </Frame>
  );
}
