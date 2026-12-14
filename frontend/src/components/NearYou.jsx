import { MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { http } from "../lib/api";
import { useArea, askArea } from "../lib/theme";
import { PetFrame } from "./PetFrame";
import { useNearby, osmLink, loadMap } from "../lib/places";
import { Loading } from "./Kit";

const Spot = ({ p, testId }) => (
  <li data-testid={testId} className="py-2 border-t border-[var(--rule)] flex items-center justify-between gap-3">
    <span className="min-w-0">
      <span className="f-display text-[18px] leading-[1.15] block">{p.name}</span>
      <span data-testid={`${testId}-away`} className="caption !text-[14px] !leading-[1.2] block">{p.away}{p.dog_park ? " · dog park" : ""}</span>
    </span>
    <a data-testid={`${testId}-maps`} href={osmLink(p)} target="_blank" rel="noopener noreferrer" aria-label={`open ${p.name} in maps`} className="btn-text spot-maps shrink-0"><MapPin size={13} />open in maps</a>
  </li>
);

export const MostSniffed = () => {
  const [top, setTop] = useState(null);
  const cafes = useNearby(useArea())?.cafes || [];
  useEffect(() => { http.get("/leaderboard").then((r) => setTop(r.data.slice(0, 5))).catch(() => setTop([])); }, []);
  return (
    <section data-testid="most-sniffed-col">
      <p className="kicker">This week</p>
      <h2 className="t-h3 mt-2">Most <em>sniffed</em> this week</h2>
      {top === null ? <Loading className="mt-5" /> : (
        <ol data-testid="near-you-top-pets" className="mt-4">
          {top.slice(0, cafes.length ? 3 : 5).map((p, i) => (
            <li key={p.id} className="border-t border-[var(--rule)]">
              <Link to={`/pet/${p.id}`} data-testid={`near-you-pet-${p.id}`} className="flex items-center gap-3 py-2.5 min-h-[44px]">
                <span className="f-display text-[28px] w-6 text-[var(--paw)]">{i + 1}</span>
                <span className="near-face shrink-0"><PetFrame pet={p} size="sm" style={{ "--pf-w": "100%" }} /></span>
                <span className="min-w-0"><span className="f-display text-[22px] block truncate">{p.name}</span><span className="caption !text-[16px]">{p.weekly_sniffs} sniffs</span></span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <Link to="/top" data-testid="most-sniffed-all" className="btn-text mt-2">see the top 10</Link>
      {cafes.length > 0 && (
        <div data-testid="pet-cafes-col" className="mt-5">
          <p className="kicker">Grab a puppuccino</p>
          <h2 className="t-h3 mt-2">Pet cafés <em>nearby</em></h2>
          <ul className="mt-3">{cafes.map((p) => <Spot key={p.id} p={p} testId="cafe-item" />)}</ul>
        </div>
      )}
    </section>
  );
};

export const ParksCol = ({ onMap }) => {
  const area = useArea();
  const [asking, setAsking] = useState(false);
  const [tries, setTries] = useState(0);
  const near = useNearby(area, tries);
  const parks = near ? near.parks : null, failed = !!near && (near.failed || near.pending) && !near.parks.length;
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
            <ul data-testid="parks-list">{parks.map((p) => <Spot key={p.id} p={p} testId="park-item" />)}</ul>
          )}
      </div>
      <button type="button" data-testid="btn-open-map" className="btn mt-4" onPointerEnter={loadMap} onFocus={loadMap} onClick={onMap}><MapPin size={16} />view the map</button>
      <p data-testid="open-map-note" className="caption !text-[15px] mt-2">check clinics, pet-friendly cafés and more nearby</p>
      <p data-testid="osm-credit" className="text-[14px] text-[var(--ink-2)] mt-3">park data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap contributors</a></p>
    </section>
  );
};
