import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import Frame, { Wordmark } from "../components/Frame";
import { Sticker } from "../components/Sticker";
import { http, deviceId } from "../lib/api";

export default function Matches() {
  const [rows, setRows] = useState(null);
  useEffect(() => { http.get("/matches", { params: { device_id: deviceId() } }).then((r) => setRows(r.data)).catch(() => setRows([])); }, []);
  return (
    <Frame>
      <div data-testid="matches-page" className="px-5 pt-4 pb-8">
        <Wordmark className="text-[28px]" />
        <h1 className="f-display text-4xl mt-4">your <span className="f-serif font-normal text-[var(--tomato)]">matches</span></h1>
        {rows && rows.length === 0 && (
          <div data-testid="matches-empty" className="card-paper p-5 mt-6 text-center">
            <p className="f-marker text-lg">no matches yet. go sniff some butts (figuratively).</p>
            <Link to="/swipe" className="btn btn-red mt-4">start swiping</Link>
          </div>
        )}
        <div className="mt-5 flex flex-col gap-4">
          {(rows || []).map(({ match, pet, my_pet }, i) => pet && (
            <Link key={match.id} to={`/match/${match.id}`} data-testid={`match-row-${match.id}`}
              className="card-paper p-3 flex items-center gap-3 rise transition-transform hover:-rotate-1" style={{ animationDelay: `${i * 40}ms` }}>
              <div className="flex -space-x-5 shrink-0"><Sticker pet={my_pet} size={54} rotate={-6} bounce={false} /><Sticker pet={pet} size={54} rotate={6} bounce={false} /></div>
              <div className="flex-1 min-w-0">
                <div className="font-extrabold truncate">{my_pet.name} × {pet.name}</div>
                <div className="f-mono text-[10px] text-[var(--muted)]">{match.via === "treat" ? "super treat" : "mutual sniff"} · {new Date(match.created_at).toLocaleDateString()}</div>
              </div>
              <div className={`f-display text-2xl ${match.report ? "" : "text-[var(--muted)] text-sm f-mono"}`}>{match.report ? `${match.report.overall}%` : "report →"}</div>
            </Link>
          ))}
        </div>
      </div>
    </Frame>
  );
}
