import { MapPin } from "lucide-react";
import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { http } from "../lib/api";
import { useArea, askArea } from "../lib/theme";
import { PetFrame } from "./PetFrame";
import { useNearby, osmLink, loadMap } from "../lib/places";
import { Loading } from "./Kit";

// how many café rows the panel has room for at 12px+ row spacing
const room = () => (window.innerWidth < 1024 ? 3 : window.innerHeight >= 860 ? 2 : window.innerHeight >= 760 ? 1 : 0);
const Spot = ({ p, testId }) => (
  <li data-testid={testId} className="spot-row">
    <span className="min-w-0">
      <span className="spot-name f-display">{p.name}</span>
      <span data-testid={`${testId}-away`} className="spot-away caption">{p.away}{p.dog_park ? " · dog park" : ""}</span>
    </span>
    <a data-testid={`${testId}-maps`} href={osmLink(p)} target="_blank" rel="noopener noreferrer" aria-label={`open ${p.name} in maps`} className="btn-text spot-maps shrink-0"><MapPin size={13} />open in maps</a>
  </li>
);

export const MostSniffed = () => {
  const [top, setTop] = useState(null);
  useEffect(() => { http.get("/leaderboard").then((r) => setTop(r.data.slice(0, 3))).catch(() => setTop([])); }, []);
  return (
    <section data-testid="most-sniffed-col" className="side-panel">
      <p className="kicker">This week</p>
      <h2 className="t-h3 mt-2">Most <em>sniffed</em> this week</h2>
      {top === null ? <div className="side-mid"><Loading className="mt-5" /></div> : (
        <ol data-testid="near-you-top-pets" className="side-mid">
          {top.map((p, i) => (
            <li key={p.id} className="spot-row">
              <Link to={`/pet/${p.id}`} data-testid={`near-you-pet-${p.id}`} className="flex items-center gap-3 w-full min-w-0">
                <span className="f-display text-[28px] w-6 text-[var(--paw)]">{i + 1}</span>
                <span className="near-face shrink-0"><PetFrame pet={p} size="sm" style={{ "--pf-w": "100%" }} /></span>
                <span className="min-w-0"><span className="f-display text-[22px] leading-tight block truncate">{p.name}</span><span className="caption !text-[15px] block">{p.weekly_sniffs} sniffs</span></span>
              </Link>
            </li>
          ))}
        </ol>
      )}
      <div className="side-foot"><Link to="/top" data-testid="most-sniffed-all" className="btn-text">see the top 10</Link></div>
    </section>
  );
};

export const ParksCol = ({ onMap }) => {
  const area = useArea();
  const [asking, setAsking] = useState(false);
  const [tries, setTries] = useState(0);
  const near = useNearby(area, tries);
  const cafes = (near?.cafes || []).slice(0, room());
  const parks = near ? near.parks.slice(0, cafes.length && window.innerWidth >= 1024 ? 2 : 3) : null, failed = !!near && (near.failed || near.pending) && !near.parks.length;
  const ask = () => { setAsking(true); askArea().catch(() => {}).finally(() => setAsking(false)); };
  return (
    <section data-testid="parks-col" className="side-panel">
      <p className="kicker">Bring a leash</p>
      <h2 className="t-h3 mt-2">Parks for a <em>sniff-about</em></h2>
      <div className="side-mid">
        {!area ? (
          <div data-testid="parks-need-location" className="mt-4">
            <p className="t-body !text-[16px]">Share your rough area to see parks near you.</p>
            <button type="button" data-testid="parks-use-location" onClick={ask} disabled={asking} className="btn mt-3">{asking ? "fetching…" : "use my location"}</button>
          </div>
        ) : parks === null ? (
          <ul data-testid="parks-loading" aria-label="finding parks near you" className="spot-list">{[0, 1, 2].map((k) => (
            <li key={k} className="spot-row" aria-hidden="true"><span className="min-w-0 flex-1"><span className="skel block h-[20px] w-[62%]" /><span className="skel block h-[13px] w-[38%] mt-2" /></span><span className="skel block h-[30px] w-[104px] rounded-full shrink-0" /></li>
          ))}</ul>
        )
          : failed ? (
            <div data-testid="parks-failed" className="mt-4"><p className="t-body !text-[16px]">Parks are napping. Try again in a bit.</p>
              <button type="button" data-testid="parks-retry" onClick={() => setTries((t) => t + 1)} className="btn mt-3">retry</button></div>
          ) : !parks.length ? <p data-testid="parks-empty" className="t-body !text-[16px] mt-4">No parks found nearby right now.</p> : (
            <ul data-testid="parks-list" className="spot-list">{parks.map((p) => <Spot key={p.id} p={p} testId="park-item" />)}</ul>
          )}
        {cafes.length > 0 && !failed && (
          <div data-testid="pet-cafes-col" className="spot-list" style={{ flexGrow: cafes.length }}>
            <p className="kicker spot-head">Pet cafés nearby</p>
            <ul className="spot-list">{cafes.map((p) => <Spot key={p.id} p={p} testId="cafe-item" />)}</ul>
          </div>
        )}
      </div>
      <div className="side-foot">
        <button type="button" data-testid="btn-open-map" className="btn" onPointerEnter={loadMap} onFocus={loadMap} onClick={onMap}><MapPin size={16} />view the map</button>
        {!failed && <p data-testid="open-map-note" className="caption">check clinics, pet-friendly cafés and more nearby</p>}
        {!failed && <p data-testid="osm-credit">park data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap contributors</a> · <a data-testid="geoapify-credit" href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer" className="underline">Powered by Geoapify</a></p>}
      </div>
    </section>
  );
};
