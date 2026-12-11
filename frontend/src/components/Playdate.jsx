import { useEffect, useState } from "react";
import { Trees, Coffee, MapPin } from "lucide-react";
import { toast } from "sonner";
import { Sheet } from "./Sheet";
import { PawSpinner } from "./PetBits";
import { Paw } from "./Doodles";
import { api, errMsg } from "../lib/api";
import { getArea, askArea } from "../lib/theme";

export const PLAYDATE_TIP = "meet in a public place, bring your own leash, keep it pet-first.";
export const mapsLink = (p) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=17/${p.lat}/${p.lon}`;
export const SpotIcon = ({ kind, size = 18 }) => kind === "cafe" ? <Coffee size={size} /> : kind === "dog_park" ? <Paw size={size} /> : <Trees size={size} />;
const DAYS = ["today", "tomorrow", "saturday", "sunday"];
const TIMES = ["morning", "afternoon", "evening"];

export const PlaydateSheet = ({ open, onClose, mid, onPosted }) => {
  const [area, setArea] = useState(getArea());
  const [spots, setSpots] = useState(null);
  const [them, setThem] = useState("");
  const [pick, setPick] = useState(null);
  const [day, setDay] = useState("saturday");
  const [time, setTime] = useState("morning");
  const [busy, setBusy] = useState(false);
  const [pending, setPending] = useState(false);
  const [tries, setTries] = useState(0);
  useEffect(() => {
    if (!open || !area) return;
    setSpots(null); setPick(null); setPending(false);
    api.get(`/conversations/${mid}/playdate-spots`, { params: { lat: area.lat, lon: area.lon } })
      .then((r) => { setSpots(r.data.spots); setPending(r.data.failed ? "failed" : !!r.data.pending); setThem(r.data.them || "them"); setPick(r.data.spots[0]?.name || null); if (r.data.pending) setTimeout(() => setTries((t) => (t < 6 ? t + 1 : t)), 8000); })
      .catch((e) => { toast.error(errMsg(e, "couldn't find spots right now")); setSpots([]); setPending(true); });
  }, [open, area, mid, tries]);
  const post = async () => {
    setBusy(true);
    try { const { data } = await api.post(`/conversations/${mid}/playdate`, { name: pick, day, time }); onPosted(data); onClose(); }
    catch (e) { toast.error(errMsg(e)); }
    setBusy(false);
  };
  return (
    <Sheet open={open} onClose={onClose} title="plan a playdate" testId="playdate-sheet">
      <p data-testid="playdate-tip" className="caption">{PLAYDATE_TIP}</p>
      {!area ? (
        <div className="mt-4 text-center">
          <p className="t-body !text-[15px] mx-auto">Share your rough area so we can find spots between you two.</p>
          <button data-testid="playdate-use-location" onClick={() => askArea().then(setArea).catch(() => toast("set your area from the near you screen"))} className="btn btn-red mt-3"><MapPin size={17} />use my location</button>
        </div>
      ) : spots === null ? <div className="py-8 flex justify-center"><PawSpinner label="finding spots between you" /></div>
        : !spots.length ? (
          <div className="mt-4 text-center">
            <p data-testid="playdate-no-spots" className="t-body !text-[15px] mx-auto">{pending === "failed" ? "parks are napping. try again in a bit" : pending ? "still sniffing out parks between you two. give it a few seconds." : "no public parks found between you yet. try again in a bit."}</p>
            <button data-testid="playdate-retry" onClick={() => setTries((t) => t + 1)} className="btn btn-paper mt-3">try again</button>
          </div>
        ) : (
        <>
          <p className="kicker mt-4">Park · roughly between you and {them}'s human</p>
          <ul className="mt-2 border-b border-[var(--rule)]">
            {spots.map((s, i) => (
              <li key={s.name}>
                <div role="radio" aria-checked={pick === s.name} tabIndex={0} data-testid={`playdate-spot-${i}`} onClick={() => setPick(s.name)} onKeyDown={(e) => e.key === "Enter" && setPick(s.name)}
                  className={`flex items-center gap-3 px-3 py-2 cursor-pointer border-t border-[var(--rule)] ${pick === s.name ? "bg-[var(--paper)]" : ""}`}>
                  <img src="/art/prop-paw-stamp.png" alt="" className="w-7 h-7 shrink-0 object-contain" style={{ opacity: pick === s.name ? 1 : 0.15 }} />
                  <div className="min-w-0 flex-1">
                    <div className="f-display text-[21px] leading-tight truncate">{s.name}</div>
                    <div className="caption !text-[14px]">you: {s.me} · them: {s.them}</div>
                  </div>
                  <a href={mapsLink(s)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} data-testid={`playdate-spot-maps-${i}`} className="btn-text inline-flex items-center !text-[13px] shrink-0">open in maps</a>
                </div>
              </li>
            ))}
          </ul>
          <p className="kicker mt-5">Day</p>
          <div className="flex flex-wrap gap-1.5 mt-1.5">{DAYS.map((d) => <button key={d} data-testid={`playdate-day-${d}`} onClick={() => setDay(d)} className={`pill min-h-[40px] text-[12.5px] ${day === d ? "pill-on" : ""}`}>{d}</button>)}</div>
          <p className="kicker mt-4">Time</p>
          <div className="flex flex-wrap gap-1.5 mt-1.5">{TIMES.map((t) => <button key={t} data-testid={`playdate-time-${t}`} onClick={() => setTime(t)} className={`pill min-h-[40px] text-[12.5px] ${time === t ? "pill-on" : ""}`}>{t}</button>)}</div>
          <button data-testid="btn-post-playdate" disabled={!pick || busy} onClick={post} className="btn btn-red mt-6">send the invite</button>
        </>
      )}
    </Sheet>
  );
};
