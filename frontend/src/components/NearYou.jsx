import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { http } from "../lib/api";
import { useArea, askArea } from "../lib/theme";
import { PetFrame } from "./PetFrame";
import { Loading } from "./Kit";

export const MostSniffed = () => {
  const [top, setTop] = useState(null);
  useEffect(() => { http.get("/leaderboard").then((r) => setTop(r.data.slice(0, 6))).catch(() => setTop([])); }, []);
  return (
    <section data-testid="most-sniffed-col">
      <p className="kicker">This week</p>
      <h2 className="t-h3 mt-2">Most <em>sniffed</em> this week</h2>
      {top === null ? <Loading className="mt-5" /> : (
        <ol data-testid="near-you-top-pets" className="mt-4">
          {top.map((p, i) => (
            <li key={p.id} className="border-t border-[var(--rule)]">
              <Link to={`/pet/${p.id}`} data-testid={`near-you-pet-${p.id}`} className="flex items-center gap-3 py-2.5 min-h-[44px]">
                <span className="f-display text-[28px] w-6 text-[var(--paw)]">{i + 1}</span>
                <PetFrame pet={p} size="sm" style={{ "--pf-w": "52px" }} />
                <span className="min-w-0"><span className="f-display text-[22px] block truncate">{p.name}</span><span className="caption !text-[16px]">{p.weekly_sniffs} sniffs</span></span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <Link to="/top" data-testid="most-sniffed-all" className="btn-text inline-flex items-center mt-2">see the top 10</Link>
    </section>
  );
};

export const ParksCol = () => {
  const area = useArea();
  const [parks, setParks] = useState(null);
  const [asking, setAsking] = useState(false);
  const [failed, setFailed] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!area) return undefined;
    let alive = true, timer;
    setParks(null); setFailed(false);
    const ask = (n) => http.get("/parks", { params: { lat: area.lat, lon: area.lon } }).then((r) => {
      if (!alive) return;
      if (r.data.pending && n < 8) { timer = setTimeout(() => ask(n + 1), 8000); return; }
      if (r.data.failed || r.data.pending) { setFailed(true); setParks([]); return; }
      setParks(r.data.parks);
    }).catch(() => { if (alive) { setFailed(true); setParks([]); } });
    ask(0);
    return () => { alive = false; clearTimeout(timer); };
  }, [area, tries]);
  const ask = () => { setAsking(true); askArea().catch(() => {}).finally(() => setAsking(false)); };
  return (
    <section data-testid="parks-col">
      <p className="kicker">Bring a leash</p>
      <h2 className="t-h3 mt-2">Parks for a <em>sniff-about</em></h2>
      <div className="mt-4">
        {!area ? (
          <div data-testid="parks-need-location">
            <p className="t-body !text-[16px]">Share your rough area to see parks near you.</p>
            <button type="button" data-testid="parks-use-location" onClick={ask} disabled={asking} className="btn mt-3">{asking ? "fetching…" : "use my location"}</button>
          </div>
        ) : parks === null ? <Loading />
          : failed ? (
            <div data-testid="parks-failed"><p className="t-body !text-[16px]">Parks are napping. Try again in a bit.</p>
              <button type="button" data-testid="parks-retry" onClick={() => setTries((t) => t + 1)} className="btn mt-3">retry</button></div>
          ) : !parks.length ? <p data-testid="parks-empty" className="t-body !text-[16px]">No parks found nearby right now.</p> : (
            <div data-testid="parks-list">
              <ul>
                {parks.map((p) => (
                  <li key={p.name} data-testid="park-item" className="py-2.5 border-t border-[var(--rule)]">
                    <div className="flex items-baseline justify-between gap-3">
                      <span className="f-display text-[21px] leading-tight min-w-0">{p.name}</span>
                      {p.dog_park && <span data-testid="dog-park-badge" className="kicker shrink-0">dog park</span>}
                    </div>
                    <div className="flex items-center justify-between gap-3">
                      <span className="caption !text-[16px] truncate">{p.distance} · {p.vibe}</span>
                      <a data-testid="park-open-maps" href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=17/${p.lat}/${p.lon}`} target="_blank" rel="noopener noreferrer"
                        aria-label={`open ${p.name} in maps`} className="btn-text shrink-0 inline-flex items-center !text-[16px]">open in maps</a>
                    </div>
                  </li>
                ))}
              </ul>
              <p data-testid="osm-credit" className="text-[16px] text-[var(--ink-2)] mt-2">park data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap contributors</a></p>
            </div>
          )}
      </div>
    </section>
  );
};
