import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { http } from "../lib/api";
import { Sticker } from "./Sticker";
import { Crown } from "./Doodles";

export const Leaderboard = () => {
  const [rows, setRows] = useState(null);
  useEffect(() => { http.get("/leaderboard").then((r) => setRows(r.data)).catch(() => setRows([])); }, []);
  return (
    <section data-testid="most-sniffed-leaderboard">
      <div className="flex items-baseline justify-between">
        <h2 className="f-display text-3xl">most <span className="f-serif font-normal text-[var(--coral-ink)]">sniffed</span></h2>
        <span className="f-mono text-[10px] text-[var(--text-muted)]">this week</span>
      </div>
      {!rows && <div className="mt-4 f-marker text-[var(--text-muted)]">counting sniffs…</div>}
      <div className="mt-4 grid grid-cols-2 gap-x-3 gap-y-5">
        {(rows || []).map((p, i) => (
          <Link key={p.id} to={`/pet/${p.id}`} data-testid={`leaderboard-pet-rank-${i + 1}`}
            className={`relative card-paper p-2.5 pt-3 flex flex-col items-center transition-transform hover:-rotate-1 hover:-translate-y-0.5 rise`}
            style={{ animationDelay: `${i * 50}ms`, transform: `rotate(${i % 2 ? 1.5 : -1.5}deg)` }}>
            <span className={`absolute -top-3 -left-2 f-display text-lg w-9 h-9 rounded-full border-2 border-[var(--edge)] flex items-center justify-center ${i === 0 ? "bg-[var(--lime)]" : "bg-[var(--surface)]"}`}>
              {i + 1}
            </span>
            {i === 0 && <Crown size={30} className="absolute -top-6 left-1/2 -ml-4 text-[var(--coral-ink)] wiggle" />}
            <Sticker pet={p} size={104} rotate={i % 2 ? 4 : -4} bounce={false} />
            <div className="mt-1.5 font-extrabold text-sm text-center leading-tight">{p.name}</div>
            <div className="f-mono text-[10px] text-[var(--text-muted)]">{p.weekly_sniffs} sniffs · {p.species}</div>
          </Link>
        ))}
      </div>
    </section>
  );
};
