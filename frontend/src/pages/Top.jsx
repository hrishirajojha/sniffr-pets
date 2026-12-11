import { Link } from "react-router-dom";
import Frame from "../components/Frame";
import { Leaderboard } from "../components/Leaderboard";

export default function Top() {
  return (
    <Frame wide>
      <div data-testid="top-page" className="wrap pt-10 md:pt-16 pb-10"><div className="paper-panel p-5 md:p-12">
        <p className="kicker">The top 10 · last 7 days</p>
        <h1 className="t-h1 mt-3">Most <em>sniffed</em> this week</h1>
        <p className="t-body mt-4">Ranked by sniffs and super treats.</p>
        <Leaderboard />
        <Link to="/swipe" data-testid="top-keep-sniffing" className="btn btn-red mt-10">keep sniffing</Link>
      </div></div>
    </Frame>
  );
}
