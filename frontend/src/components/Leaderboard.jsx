import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { http } from "../lib/api";
import { PetFrame } from "./PetFrame";
import { Loading } from "./Kit";

export const Leaderboard = () => {
  const [rows, setRows] = useState(null);
  useEffect(() => { http.get("/leaderboard").then((r) => setRows(r.data)).catch(() => setRows([])); }, []);
  if (!rows) return <Loading className="mt-8" />;
  return (
    <ol data-testid="most-sniffed-leaderboard" className="mt-10 grid md:grid-cols-2 md:gap-x-16 border-t border-[var(--rule)]">
      {rows.map((p, i) => (
        <li key={p.id} className="border-b border-[var(--rule)]">
          <Link to={`/pet/${p.id}`} data-testid={`leaderboard-pet-rank-${i + 1}`} className="flex items-center gap-5 py-4 min-h-[44px]">
            <span className="f-display text-[44px] leading-none w-12 text-[var(--paw)]">{i + 1}</span>
            <PetFrame pet={p} size="sm" style={{ "--pf-w": "76px" }} />
            <span className="min-w-0 flex-1">
              <span className="f-display text-[30px] leading-none block truncate">{p.name}</span>
              <span className="caption block mt-1">{[p.breed || p.species, `${p.age} yrs`].join(" · ")}</span>
            </span>
            <span className="text-right shrink-0"><span className="f-display text-[28px] leading-none block">{p.weekly_sniffs}</span><span className="kicker">sniffs</span></span>
          </Link>
        </li>
      ))}
    </ol>
  );
};
