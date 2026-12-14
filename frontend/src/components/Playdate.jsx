import { MapPin } from "lucide-react";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { Sheet } from "./Sheet";
import { Loading, Tag, Peek } from "./Kit";
import { api, http, errMsg } from "../lib/api";
import { KIND_LABEL } from "../lib/places";
import { getArea, askArea } from "../lib/theme";

export const PLAYDATE_TIP = "Meet in a public place, bring your own leash, keep it pet-first.";
export const mapsLink = (p) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=17/${p.lat}/${p.lon}`;
const DAYS = ["today", "tomorrow", "saturday", "sunday"];
const TIMES = ["morning", "afternoon", "evening"];

// replace = an open invite being moved to another day (keeps its park)
// preset = a place picked on the near-you map
export const PlaydateSheet = ({ open, onClose, mid, onPosted, replace = null, preset = null }) => {
  const [area, setArea] = useState(getArea());
  const [spots, setSpots] = useState(null);
  const [them, setThem] = useState("them");
  const [pick, setPick] = useState(null);
  const [typed, setTyped] = useState("");
  const [day, setDay] = useState("saturday");
  const [time, setTime] = useState("morning");
  const [busy, setBusy] = useState(false);
  const [slow, setSlow] = useState(false);
  const [near, setNear] = useState([]);
  const run = useRef(0);

  useEffect(() => {
    if (!open) return undefined;
    const id = ++run.current;
    let timer;
    const kept = replace?.place ? [replace.place] : preset ? [preset] : [];
    setSpots(kept.length ? kept : null); setPick(kept[0]?.name || null); setTyped(""); setSlow(false);
    setDay(replace ? DAYS[(DAYS.indexOf(replace.day) + 1) % DAYS.length] : "saturday"); setTime(replace?.time || "morning");
    if (!area) return undefined;
    // pet cafés, dog parks, shops and the like from the near-you map, closest first
    http.get("/map/places", { params: { s: area.lat - 0.04, n: area.lat + 0.04, w: area.lon - 0.05, e: area.lon + 0.05 } })
      .then((r) => { if (run.current === id) setNear(r.data.places.filter((p) => p.kind !== "park" || p.dog_park).slice(0, 5)); }).catch(() => {});
    // after 4s without parks, stop waiting and let the human type one
    const giveUp = setTimeout(() => { if (run.current === id) { setSlow(true); setSpots((s) => s || []); } }, 4000);
    const ask = (n) => api.get(`/conversations/${mid}/playdate-spots`, { params: { lat: area.lat, lon: area.lon }, timeout: 15000 }).then((r) => {
      if (run.current !== id) return;
      setThem(r.data.them || "them");
      if (r.data.spots.length) {
        clearTimeout(giveUp); setSlow(false);
        setSpots((cur) => { const have = new Set((cur || []).map((s) => s.name)); return [...(cur || []), ...r.data.spots.filter((s) => !have.has(s.name))].slice(0, 6); });
        setPick((p) => p || r.data.spots[0].name);
      } else { setSlow(true); setSpots((s) => s || []); }
      if ((r.data.pending || r.data.more) && n < 5) timer = setTimeout(() => ask(n + 1), 6000);
    }).catch(() => { if (run.current === id) { setSlow(true); setSpots((s) => s || []); } });
    ask(0);
    return () => { clearTimeout(giveUp); clearTimeout(timer); };
  }, [open, area, mid, replace, preset]);

  const name = typed.trim() || pick;
  const post = async () => {
    setBusy(true);
    try {
      const place = typed.trim() ? null : [preset, ...near].find((p) => p && p.name === name);
      const { data } = await api.post(`/conversations/${mid}/playdate`, { name, day, time, custom: !!typed.trim() || !!place, ...(place ? { lat: place.lat, lon: place.lon, kind: place.dog_park ? "dog_park" : place.kind } : {}), ...(replace ? { replaces: replace.id } : {}) });
      onPosted(data); onClose();
    } catch (e) { toast(errMsg(e, "Couldn't send that. Try again.")); }
    setBusy(false);
  };

  return (
    <Sheet open={open} onClose={onClose} title={replace ? "Pick another day" : "Plan a playdate"} testId="playdate-sheet">
      <p data-testid="playdate-tip" className="caption">{PLAYDATE_TIP}</p>
      {!area ? (
        <div className="mt-5">
          <p className="t-body !text-[16px]">Share your rough area so we can find parks between you two.</p>
          <button type="button" data-testid="playdate-use-location" onClick={() => askArea().then(setArea).catch(() => toast("Set your area from the near you page."))} className="btn mt-3">use my location</button>
        </div>
      ) : spots === null ? <div className="py-8"><Loading /></div> : (
        <>
          <p className="kicker mt-5">{preset ? "Meeting spot" : `Park · roughly between you and ${them}'s human`}</p>
          {spots.length > 0 && (
            <ul data-testid="playdate-spots" className="mt-2 border-b border-[var(--rule)]">
              {spots.map((s, i) => {
                const on = !typed.trim() && pick === s.name;
                return (
                  <li key={s.name}>
                    <div role="radio" aria-checked={on} tabIndex={0} data-testid={`playdate-spot-${i}`} onClick={() => { setPick(s.name); setTyped(""); }} onKeyDown={(e) => e.key === "Enter" && (setPick(s.name), setTyped(""))}
                      className={`flex items-center gap-3 px-3 py-2 min-h-[44px] cursor-pointer border-t border-[var(--rule)] ${on ? "bg-[var(--paper)]" : ""}`}>
                      <img src="/art/prop-paw-stamp.png" alt="" className="w-7 h-7 shrink-0 object-contain" style={{ opacity: on ? 1 : 0.15 }} />
                      <div className="min-w-0 flex-1">
                        <div className="f-display text-[21px] leading-tight truncate">{s.name}</div>
                        {s.me && <div className="caption !text-[16px]">you: {s.me} · them: {s.them}</div>}
                      </div>
                      {s.lat != null && <a href={mapsLink(s)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} data-testid={`playdate-spot-maps-${i}`} className="btn-text shrink-0"><MapPin size={14} />open in maps</a>}
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {near.length > 0 && (
            <>
              <p className="kicker mt-4">Or a pet place near you</p>
              <ul data-testid="playdate-places" className="mt-2 border-b border-[var(--rule)]">
                {near.map((s, i) => {
                  const on = !typed.trim() && pick === s.name;
                  return (
                    <li key={s.id}>
                      <div role="radio" aria-checked={on} tabIndex={0} data-testid={`playdate-place-${i}`} onClick={() => { setPick(s.name); setTyped(""); }} onKeyDown={(e) => e.key === "Enter" && (setPick(s.name), setTyped(""))}
                        className={`flex items-center gap-3 px-3 py-2 min-h-[44px] cursor-pointer border-t border-[var(--rule)] ${on ? "bg-[var(--paper)]" : ""}`}>
                        <img src="/art/prop-paw-stamp.png" alt="" className="w-7 h-7 shrink-0 object-contain" style={{ opacity: on ? 1 : 0.15 }} />
                        <div className="min-w-0 flex-1">
                          <div className="f-display text-[21px] leading-tight truncate">{s.name}</div>
                          <div className="caption !text-[16px]">{s.dog_park ? "Dog park" : KIND_LABEL[s.kind]}</div>
                        </div>
                        <a href={mapsLink(s)} target="_blank" rel="noopener noreferrer" onClick={(e) => e.stopPropagation()} data-testid={`playdate-place-maps-${i}`} className="btn-text shrink-0"><MapPin size={14} />open in maps</a>
                      </div>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
          {slow && !spots.length && <p data-testid="playdate-slow" className="t-body !text-[16px] mt-2">Parks are slow to load right now. Type one below; the list fills in if it arrives.</p>}
          <label className="block mt-4">
            <span className="text-[16px] font-medium text-[var(--ink-2)]">{spots.length ? "or type a park name" : "type a park name"}</span>
            <input data-testid="playdate-custom-park" className="field mt-1 w-full" value={typed} maxLength={60} placeholder="e.g. Cubbon Park" onChange={(e) => setTyped(e.target.value)} />
          </label>
          <p className="kicker mt-5">Day</p>
          <div className="flex flex-wrap gap-2 mt-2">{DAYS.map((d) => <Tag key={d} on={day === d} data-testid={`playdate-day-${d}`} onClick={() => setDay(d)}>{d}</Tag>)}</div>
          <p className="kicker mt-4">Time</p>
          <div className="flex flex-wrap gap-2 mt-2">{TIMES.map((t) => <Tag key={t} on={time === t} data-testid={`playdate-time-${t}`} onClick={() => setTime(t)}>{t}</Tag>)}</div>
          {name ? <button type="button" data-testid="btn-post-playdate" disabled={busy} onClick={post} className="btn btn-red mt-6"><Peek pet="pug" />{busy ? "fetching…" : "send the invite"}</button> : <p data-testid="playdate-need-park" className="caption mt-6">Pick or type a park to send the invite.</p>}
        </>
      )}
    </Sheet>
  );
};
