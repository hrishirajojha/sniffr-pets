import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Trees, MapPin } from "lucide-react";
import { http } from "../lib/api";
import { useArea, askArea } from "../lib/theme";
import { Sticker } from "./Sticker";
import { Paw } from "./Doodles";
import { PawDivider, PawSpinner, SleepingPet } from "./PetBits";

const Parks = () => {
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
  if (!area) return (
    <div data-testid="parks-need-location" className="rounded-[22px] bg-[var(--surface-2)] p-4 text-center">
      <Trees size={22} className="mx-auto text-[var(--text-muted)]" />
      <p className="text-[13.5px] font-bold mt-1.5">share your area to see parks near you</p>
      <button data-testid="parks-use-location" onClick={ask} disabled={asking} className="min-h-[44px] text-[13px] font-black text-[var(--coral-ink)] underline underline-offset-4 inline-flex items-center gap-1">
        <MapPin size={14} />{asking ? "finding you…" : "use my location"}
      </button>
    </div>
  );
  if (parks === null) return <div className="py-6 flex justify-center"><PawSpinner size={16} label="finding parks" /></div>;
  if (failed) return (
    <div data-testid="parks-failed" className="rounded-[22px] bg-[var(--surface-2)] p-4 text-center">
      <p className="text-[13.5px] font-bold">parks are napping. try again in a bit</p>
      <button data-testid="parks-retry" onClick={() => setTries((t) => t + 1)} className="pill min-h-[44px] mt-2 text-[13px]">retry</button>
    </div>
  );
  if (!parks.length) return <p data-testid="parks-empty" className="text-[13px] font-bold text-[var(--text-muted)] px-1">no parks found nearby right now. the squirrels are hiding them.</p>;
  return (
    <div data-testid="parks-list">
      <ul className="flex flex-col gap-2">
        {parks.map((p) => (
          <li key={p.name} data-testid="park-item" className="flex items-center gap-3 rounded-[22px] bg-[var(--surface)] shadow-soft px-3 py-2.5">
            <span className="relative w-10 h-10 shrink-0 rounded-full bg-[var(--mint)] flex items-center justify-center">
              <Trees size={19} />
              {p.dog_park && <span data-testid="dog-park-badge" title="dog park" className="absolute -top-1 -left-1 w-5 h-5 rounded-full bg-[var(--accent)] flex items-center justify-center"><Paw size={11} /></span>}
            </span>
            <div className="min-w-0 flex-1">
              <div className="text-[14px] font-black truncate">{p.name}</div>
              <div className="text-[11.5px] font-bold text-[var(--text-muted)] truncate">{p.distance} · <span className="f-marker text-[14px]">{p.vibe}</span></div>
            </div>
            <a data-testid="park-open-maps" href={`https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=17/${p.lat}/${p.lon}`} target="_blank" rel="noopener noreferrer"
              aria-label={`open ${p.name} in maps`} className="min-tap shrink-0 rounded-full flex items-center justify-center text-[11px] font-black text-[var(--coral-ink)] hover:bg-[var(--surface-2)] px-1">open in maps</a>
          </li>
        ))}
      </ul>
      <p data-testid="osm-credit" className="text-[10px] font-bold text-[var(--text-muted)] mt-2 px-1">park data © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noopener noreferrer" className="underline">OpenStreetMap contributors</a></p>
    </div>
  );
};

export const NearYou = () => {
  const [top, setTop] = useState(null);
  useEffect(() => { http.get("/leaderboard").then((r) => setTop(r.data.slice(0, 6))).catch(() => setTop([])); }, []);
  return (
    <div data-testid="near-you-panel" className="h-full overflow-y-auto hide-scroll px-5 py-5 flex flex-col">
      <h2 className="f-display text-[26px]">near you</h2>
      <p className="text-[12.5px] font-bold text-[var(--text-muted)]">tonight's most-sniffed pets</p>
      <div data-testid="near-you-top-pets" className="grid grid-cols-3 gap-2 mt-3">
        {top === null ? <div className="col-span-3 py-4 flex justify-center"><PawSpinner size={16} /></div> : top.map((p, i) => (
          <Link key={p.id} to={`/pet/${p.id}`} data-testid={`near-you-pet-${p.id}`} className="flex flex-col items-center gap-1 rounded-[20px] py-2 hover:bg-[var(--surface-2)] transition-colors">
            <Sticker pet={p} size={64} rotate={i % 2 ? 5 : -5} />
            <span className="text-[12px] font-black truncate max-w-full">{p.name}</span>
          </Link>
        ))}
      </div>
      <PawDivider className="my-4" />
      <h3 className="f-display text-[20px] mb-2">parks for a sniff-about</h3>
      <Parks />
      <PawDivider className="my-4" />
      <div data-testid="chat-empty-state" className="flex flex-col items-center text-center pb-2">
        <SleepingPet size={110} />
        <p className="f-display text-[20px] mt-2">no chat open.</p>
        <p className="f-marker text-[20px] text-[var(--text-muted)]">go sniff someone.</p>
      </div>
    </div>
  );
};
