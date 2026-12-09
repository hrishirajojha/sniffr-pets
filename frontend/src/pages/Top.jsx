import Frame, { Wordmark } from "../components/Frame";
import { Leaderboard } from "../components/Leaderboard";

export default function Top() {
  return (
    <Frame>
      <div className="px-5 pt-4 pb-8">
        <Wordmark className="text-[28px]" />
        <p className="f-mono text-[11px] text-[var(--text-muted)] mt-4 mb-4">ranked by sniffs + super treats in the last 7 days</p>
        <Leaderboard />
      </div>
    </Frame>
  );
}
