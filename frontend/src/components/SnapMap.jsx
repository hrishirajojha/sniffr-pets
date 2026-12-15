import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import maplibregl from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
import { LocateFixed, MapPin, Navigation, X, Clock, ArrowLeft, SlidersHorizontal, Check } from "lucide-react";
import { toast } from "@/lib/toast";
import { PlaydateSheet } from "./Playdate";
import { PetFrame, CropImg } from "./PetFrame";
import { http, api, deviceId, thumbSrc } from "../lib/api";
import { cropCss } from "../lib/crop";
import { askArea } from "../lib/theme";
import { SwipeButtons } from "./SwipeDeck";
import { KIND_LABEL } from "../lib/places";

const CARTO = "https://basemaps.cartocdn.com/gl/positron-gl-style/style.json";
const TILE_KEY = process.env.REACT_APP_MAPTILER_KEY;
const KEYED = TILE_KEY ? `https://api.maptiler.com/maps/positron/style.json?key=${TILE_KEY}` : null;
const getStyle = (u) => fetch(u).then((r) => (r.ok ? r.json() : Promise.reject(new Error("style"))));
const RASTER = { version: 8, sources: { r: { type: "raster", tiles: ["a", "b", "c", "d"].map((s) => `https://${s}.basemaps.cartocdn.com/light_nolabels/{z}/{x}/{y}.png`), tileSize: 256, attribution: "© OpenStreetMap contributors © CARTO" } },
  layers: [{ id: "bg", type: "background", paint: { "background-color": "#F6EFE2" } }, { id: "r", type: "raster", source: "r", paint: { "raster-saturation": -0.4, "raster-opacity": 0.85 } }] };
const CREAM = "#F6EFE2", SAGE = "#C9D6B5", WATER = "#CDE1E9", ROAD = "#E6E1D8", CASE = "#D9D2C6", TEXT = "#8A7B6C";
// the free Carto style, repainted in sniffr colours with only the big labels kept
const soften = (st) => {
  const layers = [];
  st.layers.forEach((l) => {
    const id = l.id, p = { ...(l.paint || {}) };
    if (l.type === "symbol") {
      if (/^(poi_|housenumber|roadname_minor|roadname_sec|waterway_label)/.test(id)) return;
      p["text-color"] = TEXT; p["text-halo-color"] = "rgba(246,239,226,.9)"; if (p["icon-color"]) p["icon-color"] = TEXT;
    } else if (l.type === "background") p["background-color"] = CREAM;
    else if (/^water/.test(id)) { if (l.type === "fill") p["fill-color"] = WATER; else p["line-color"] = WATER; }
    else if (/^(landcover|park_|landuse$)/.test(id)) { p["fill-color"] = SAGE; p["fill-opacity"] = 0.75; }
    else if (id === "landuse_residential") p["fill-color"] = "#F1E9DA";
    else if (/^building/.test(id)) p["fill-color"] = id === "building" ? "#EBE2D2" : "#EFE7D9";
    else if (l.type === "line" && /^(road|tunnel|bridge)_/.test(id)) p["line-color"] = /_case/.test(id) ? CASE : /path/.test(id) ? "#E2DACB" : ROAD;
    else if (l.type === "line") p["line-color"] = /^boundary/.test(id) ? "#D6CCBB" : "#E0D9CC";
    layers.push({ ...l, paint: p });
  });
  return { ...st, layers };
};

export const KINDS = [["pets", "pets"], ["cafe", "cafés"], ["vet", "vets"], ["park", "parks"], ["shop", "pet shops"], ["groomer", "groomers"]];
const ICON = {
  cafe: '<path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2M8 3v3M12 3v3"/>',
  vet: '<path d="M12 5v14M5 12h14"/>',
  park: '<path d="M12 3 6 12h3l-4 6h14l-4-6h3z"/><path d="M12 18v3"/>',
  shop: '<path d="M17 10c.7-.7 1.69 0 2.5 0a2.5 2.5 0 1 0 0-5 .5.5 0 0 1-.5-.5 2.5 2.5 0 1 0-5 0c0 .81.7 1.8 0 2.5l-7 7c-.7.7-1.69 0-2.5 0a2.5 2.5 0 0 0 0 5c.28 0 .5.22.5.5a2.5 2.5 0 1 0 5 0c0-.81-.7-1.8 0-2.5Z"/>',
  groomer: '<circle cx="6" cy="6" r="3"/><path d="M8.12 8.12 12 12"/><path d="M20 4 8.12 15.88"/><circle cx="6" cy="18" r="3"/><path d="M14.8 14.8 20 20"/>',
};
const svg = (k, s = 16) => `<svg viewBox="0 0 24 24" width="${s}" height="${s}" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICON[k]}</svg>`;
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const face = (p) => { const c = cropCss(p.crop); return `<img src="${esc(thumbSrc(p.photo_url))}" alt="" width="48" height="48" draggable="false" style="object-position:${c.objectPosition || "50% 50%"};transform-origin:${c.transformOrigin || "50% 50%"};transform:${c.transform}"/>`; };
const km = (a, b, c, d) => { const p = Math.PI / 180, h = Math.sin(((c - a) * p) / 2) ** 2 + Math.cos(a * p) * Math.cos(c * p) * Math.sin(((d - b) * p) / 2) ** 2; return 12742 * Math.asin(Math.sqrt(h)); };
const away = (k) => (k < 1 ? "under 1 km away" : `~${k.toFixed(1)} km away`);
const directions = (p) => (/iPhone|iPad|Macintosh/.test(navigator.userAgent) ? `https://maps.apple.com/?daddr=${p.lat},${p.lon}&q=${encodeURIComponent(p.name)}` : `https://www.google.com/maps/dir/?api=1&destination=${p.lat},${p.lon}`);

const PetSheet = ({ pet, busy, onAction, onClose }) => {
  const nav = useNavigate();
  return (
    <div data-testid="map-pet-sheet" role="dialog" aria-label={pet.name} className="map-sheet rise">
      <button type="button" data-testid="map-sheet-close" aria-label="close" onClick={onClose} className="map-sheet-x"><X size={18} /></button>
      <div className="flex gap-4 items-start">
        <button type="button" data-testid="map-pet-photo" aria-label={`open ${pet.name}'s profile`} onClick={() => nav(`/pet/${pet.id}`)} className="map-sheet-photo"><CropImg src={thumbSrc(pet.photo_url)} crop={pet.crop} alt={pet.name} /></button>
        <div className="min-w-0 flex-1 pr-7">
          <h2 data-testid="map-pet-name" className="f-display text-[28px] leading-none truncate">{pet.name}</h2>
          <p data-testid="map-pet-meta" className="caption mt-1">{[pet.age != null && `${pet.age} yrs`, pet.species, pet.breed].filter(Boolean).join(" · ")}</p>
          <p data-testid="map-pet-away" className="mt-1 text-[15px] text-[var(--ink-2)] flex items-center gap-1"><MapPin size={14} />{pet.away}</p>
          <ul data-testid="map-pet-quirks" className="labels tags-one mt-2 flex">{(pet.traits || []).slice(0, 3).map((t) => <li key={t} className="tag">{t}</li>)}</ul>
        </div>
      </div>
      <div data-testid="map-pet-actions" className="mt-3"><SwipeButtons small disabled={busy} onAction={onAction} /></div>
    </div>
  );
};

const placeKind = (p) => (p.dog_park ? "Dog park" : p.likely ? "Likely pet-friendly café · outdoor seating" : KIND_LABEL[p.kind]);
// directions, or an invite: pick one of your matches, then the usual playdate sheet opens with this spot filled in
const PlaceSheet = ({ place, here, allowed, onGate, onClose }) => {
  const nav = useNavigate();
  const [who, setWho] = useState(null);
  const [mid, setMid] = useState(null);
  useEffect(() => { setWho(null); setMid(null); }, [place.id]);
  const plan = () => {
    if (!allowed) return onGate();
    setWho("loading");
    api.get("/inbox").then((r) => { if (!r.data.length) { setWho(null); toast("No matches yet. Sniff a few pets first, then invite one here."); } else setWho(r.data); })
      .catch(() => { setWho(null); toast("Add your pet and match with someone first, then invite them here."); });
  };
  return (
    <div data-testid="map-place-sheet" role="dialog" aria-label={place.name} className="map-sheet rise">
      <button type="button" data-testid="map-sheet-close" aria-label="close" onClick={onClose} className="map-sheet-x"><X size={18} /></button>
      <div className="flex gap-3 items-start pr-7">
        <span className={`place-sq k-${place.kind} ${place.likely ? "is-likely" : ""} shrink-0`} dangerouslySetInnerHTML={{ __html: svg(place.kind, 18) }} />
        <div className="min-w-0 flex-1">
          <h2 data-testid="map-place-name" className="f-display text-[24px] leading-tight">{place.name}</h2>
          <p data-testid="map-place-meta" className="caption mt-0.5">{placeKind(place)}{here ? ` · ${away(km(here.lat, here.lon, place.lat, place.lon))}` : ""}</p>
          {place.likely && <p data-testid="map-place-likely-note" className="mt-1 text-[14px] text-[var(--ink-2)]">Not confirmed. Ask before bringing your pet inside.</p>}
          {place.address && <p data-testid="map-place-address" className="mt-1.5 text-[15px] text-[var(--ink-2)] flex items-start gap-1.5"><MapPin size={14} className="shrink-0 mt-[3px]" />{place.address}</p>}
          {place.hours && <p data-testid="map-place-hours" className="mt-1 text-[15px] text-[var(--ink-2)] flex items-start gap-1.5"><Clock size={14} className="shrink-0 mt-[3px]" />{place.hours}</p>}
        </div>
      </div>
      {Array.isArray(who) ? (
        <div data-testid="map-playdate-matches" className="mt-4">
          <p className="kicker flex items-center gap-2"><button type="button" data-testid="map-playdate-back" aria-label="back" onClick={() => setWho(null)} className="bg-transparent border-0 p-0 cursor-pointer text-inherit flex"><ArrowLeft size={15} /></button>Invite who?</p>
          <div className="mt-2 flex gap-3 overflow-x-auto hide-scroll pb-1">
            {who.map((m) => (
              <button key={m.id} type="button" data-testid={`map-playdate-match-${m.id}`} onClick={() => setMid(m.id)} className="shrink-0 bg-transparent border-0 p-0 cursor-pointer flex flex-col items-center gap-1">
                <PetFrame pet={m.pet} size="sm" style={{ "--pf-w": "60px" }} /><span className="f-display text-[17px] max-w-[76px] truncate">{m.pet.name}</span>
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="mt-4 flex flex-wrap gap-3">
          <a data-testid="map-place-directions" href={directions(place)} target="_blank" rel="noopener noreferrer" className="btn"><Navigation size={16} />directions</a>
          <button type="button" data-testid="map-place-playdate" disabled={who === "loading"} onClick={plan} className="btn">{who === "loading" ? "fetching…" : "plan a playdate here"}</button>
        </div>
      )}
      <PlaydateSheet open={!!mid} mid={mid} preset={place} onClose={() => setMid(null)} onPosted={() => nav(`/chat/${mid}`)} />
    </div>
  );
};

export const SnapMap = ({ area, send, onCards, onAskCity, allowed, onGate }) => {
  const box = useRef(null), mapRef = useRef(null), pins = useRef(new Map()), spots = useRef(new Map()), got = useRef(null), poll = useRef(null);
  const [ready, setReady] = useState(false);
  const [pets, setPets] = useState([]);
  const [places, setPlaces] = useState([]);
  const [on, setOn] = useState(() => Object.fromEntries(KINDS.map(([k]) => [k, true])));
  const [sel, setSel] = useState(null);
  const [busy, setBusy] = useState(false);
  const [menu, setMenu] = useState(false);
  const [petsUp, setPetsUp] = useState(false);
  const [note, setNote] = useState(null);
  const [locating, setLocating] = useState(false);
  const off = KINDS.filter(([k]) => !on[k]).length;
  const live = useRef({}); live.current = { on, pets, setSel };
  const askRef = useRef(null);
  askRef.current = (b, n = 0) => {
      setNote("places");
    http.get("/map/places", { params: b }).then((r) => {
      setPlaces((cur) => { const m = new Map(cur.map((p) => [p.id, p])); r.data.places.forEach((p) => m.set(p.id, p)); return [...m.values()].slice(-700); });
      if (r.data.pending && n < 12) poll.current = setTimeout(() => askRef.current(b, n + 1), 2000); else { setNote(r.data.failed || r.data.pending ? "failed" : null); if (r.data.failed || r.data.pending) got.current = null; }
    }).catch(() => { got.current = null; setNote("failed"); });
  };


  useEffect(() => {
    let dead = false, map;
    const start = (style) => {
      if (dead) return;
      map = new maplibregl.Map({ container: box.current, style, center: area ? [area.lon, area.lat] : [20, 25], zoom: area ? 13 : 1.6, minZoom: 1.5, maxZoom: 18, attributionControl: { compact: false, customAttribution: '<a href="https://www.geoapify.com/" target="_blank" rel="noopener noreferrer">Powered by Geoapify</a>' }, dragRotate: false, pitchWithRotate: false });
      map.touchZoomRotate.disableRotation();
      map.addControl(new maplibregl.NavigationControl({ showCompass: false }), "bottom-right");
      map.once("style.load", () => {
        const empty = { type: "FeatureCollection", features: [] };
        map.addSource("heat", { type: "geojson", data: empty });
        map.addSource("pets", { type: "geojson", data: empty, cluster: true, clusterRadius: 58, clusterMaxZoom: 15 });
        const before = map.getStyle().layers.find((l) => l.type === "symbol")?.id;
        map.addLayer({ id: "pet-glow", type: "heatmap", source: "heat", maxzoom: 16, paint: {
          "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 9, 26, 13, 70, 16, 130], "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 9, 0.8, 14, 1.3], "heatmap-opacity": 0.8,
          "heatmap-color": ["interpolate", ["linear"], ["heatmap-density"], 0, "rgba(255,196,120,0)", 0.25, "rgba(255,206,140,.30)", 0.6, "rgba(255,176,112,.50)", 1, "rgba(238,128,92,.62)"] } }, before);
        map.addLayer({ id: "pet-pts", type: "circle", source: "pets", paint: { "circle-radius": 1, "circle-opacity": 0 } });
        mapRef.current = map; setReady(true);
      });
    };
    (KEYED ? getStyle(KEYED).catch(() => getStyle(CARTO)) : getStyle(CARTO)).then((s) => start(soften(s))).catch(() => start(RASTER));
    return () => { dead = true; clearTimeout(poll.current); map?.remove(); mapRef.current = null; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // pets around the chosen area (the server nudges every pet ~500 m, the same way each time)
  // asked straight away, while the map code and tiles are still arriving: our own pets first, places right behind
  useEffect(() => {
    if (!area) return;
    http.get("/map", { params: { device_id: deviceId(), lat: area.lat, lon: area.lon } }).then((r) => setPets(r.data.pets)).catch(() => setPets([]));
    const dy = 5 / 111, dx = 5 / (111 * Math.max(0.2, Math.cos((area.lat * Math.PI) / 180)));
    got.current = { lat: area.lat, lon: area.lon }; clearTimeout(poll.current);
    askRef.current({ s: +(area.lat - dy).toFixed(4), n: +(area.lat + dy).toFixed(4), w: +(area.lon - dx).toFixed(4), e: +(area.lon + dx).toFixed(4) });
    const m = mapRef.current;
    if (m && km(m.getCenter().lat, m.getCenter().lng, area.lat, area.lon) > 0.2) m.flyTo({ center: [area.lon, area.lat], zoom: 13, duration: 900 });
  }, [area?.lat, area?.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  // pet pins: single faces, or 2–3 overlapping faces with a count when they sit close together
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return undefined;
    const shown = on.pets ? pets : [];
    const fc = { type: "FeatureCollection", features: shown.map((p) => ({ type: "Feature", id: p.id, properties: { pid: p.id }, geometry: { type: "Point", coordinates: [p.lon, p.lat] } })) };
    map.getSource("pets").setData(fc); map.getSource("heat").setData(fc);
    const byId = new Map(pets.map((p) => [p.id, p]));
    const sync = () => {
      if (!map.isSourceLoaded("pets")) return;
      const want = new Map();
      map.querySourceFeatures("pets").forEach((f) => { const key = f.properties.cluster ? `c${f.properties.cluster_id}:${f.properties.point_count}` : `p${f.properties.pid}`; if (!want.has(key)) want.set(key, f); });
      pins.current.forEach((m, key) => { if (!want.has(key)) { m.remove(); pins.current.delete(key); } });
      setPetsUp(true);
      want.forEach((f, key) => {
        if (pins.current.has(key)) return;
        const el = document.createElement("button"); el.type = "button";
        if (f.properties.cluster) {
          el.className = "snap-cluster"; el.dataset.testid = "map-pet-cluster"; const label = `${f.properties.point_count} pets here`; el.title = label;
          el.innerHTML = `<span class="sc-faces"></span><b>${f.properties.point_count}</b>`;
          map.getSource("pets").getClusterLeaves(f.properties.cluster_id, 3, 0).then((ls) => { el.firstChild.innerHTML = ls.map((l) => byId.get(l.properties.pid)).filter(Boolean).map((p) => `<i>${face(p)}</i>`).join(""); }).catch(() => {});
          el.onclick = () => map.getSource("pets").getClusterExpansionZoom(f.properties.cluster_id).then((z) => map.easeTo({ center: f.geometry.coordinates, zoom: Math.min(z + 0.3, 17) })).catch(() => {});
        } else {
          const p = byId.get(f.properties.pid); if (!p) return;
          el.className = "snap-pin"; el.dataset.testid = `map-pet-pin-${p.id}`; el.title = p.name; el.innerHTML = face(p);
          el.onclick = () => live.current.setSel({ pet: p });
        }
        pins.current.set(key, new maplibregl.Marker({ element: el }).setLngLat(f.geometry.coordinates).addTo(map)); el.setAttribute("aria-label", el.title);
      });
    };
    const src = (e) => e.sourceId === "pets" && sync();
    map.on("move", sync); map.on("idle", sync); map.on("sourcedata", src); map.setLayoutProperty("pet-glow", "visibility", on.pets ? "visible" : "none");
    return () => { map.off("move", sync); map.off("idle", sync); map.off("sourcedata", src); pins.current.forEach((m) => m.remove()); pins.current.clear(); };
  }, [pets, on.pets, ready]);

  // pet places from OpenStreetMap: asked again only when the view leaves the box already fetched
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return undefined;
    let timer;
    // ~5 km around the centre (the same box the near-you lists warm up); asked again only after a real move
    const look = () => {
      if (map.getZoom() < 11.5) { setNote((x) => (x === "places" ? x : "zoom")); return; }
      setNote((x) => (x === "zoom" ? null : x));
      const c = map.getCenter(), g = got.current;
      if (g && km(g.lat, g.lon, c.lat, c.lng) < 3) return;
      const dy = 5 / 111, dx = 5 / (111 * Math.max(0.2, Math.cos((c.lat * Math.PI) / 180)));
      got.current = { lat: c.lat, lon: c.lng }; clearTimeout(poll.current);
      askRef.current({ s: +(c.lat - dy).toFixed(4), n: +(c.lat + dy).toFixed(4), w: +(c.lng - dx).toFixed(4), e: +(c.lng + dx).toFixed(4) });
    };
    const later = () => { clearTimeout(timer); timer = setTimeout(look, 450); };
    map.on("moveend", later);
    window.__mapRetry = () => { got.current = null; look(); };
    return () => { map.off("moveend", later); clearTimeout(timer); delete window.__mapRetry; };
  }, [ready]);

  useEffect(() => {
    const map = mapRef.current;
    if (!map || !ready) return;
    if (!petsUp) return;
    const want = new Map(places.filter((p) => on[p.kind]).map((p) => [p.id, p]));
    spots.current.forEach((m, id) => { if (!want.has(id)) { m.remove(); spots.current.delete(id); } });
    want.forEach((p, id) => {
      if (spots.current.has(id)) return;
      const el = document.createElement("button"); el.type = "button"; el.className = `place-sq k-${p.kind}${p.likely ? " is-likely" : ""}`; el.dataset.testid = `map-place-${p.kind}`; el.title = `${p.name} · ${placeKind(p)}`;
      el.innerHTML = svg(p.kind); el.onclick = () => live.current.setSel({ place: p });
      spots.current.set(id, new maplibregl.Marker({ element: el }).setLngLat([p.lon, p.lat]).addTo(map)); el.setAttribute("aria-label", el.title);
    });
  }, [places, on, ready, petsUp]);
  useEffect(() => { if (!ready) return undefined; const t = setTimeout(() => setPetsUp(true), 1200); return () => clearTimeout(t); }, [ready]);
  useEffect(() => () => { spots.current.forEach((m) => m.remove()); }, []);
  useEffect(() => { const k = (e) => e.key === "Escape" && (setSel(null), setMenu(false)); window.addEventListener("keydown", k); return () => window.removeEventListener("keydown", k); }, []);

  const act = async (action) => {
    const pet = sel.pet; setBusy(true);
    await send(pet, action);
    setBusy(false);
    setPets((ps) => ps.map((p) => (p.id === pet.id ? { ...p, seen: true } : p)));
    const next = pets.find((p) => p.id !== pet.id && !p.seen);
    setSel(next ? { pet: next } : null);
    if (next) mapRef.current?.easeTo({ center: [next.lon, next.lat], zoom: Math.max(mapRef.current.getZoom(), 14), duration: 700 });
  };
  const locate = () => { setLocating(true); askArea().then((a) => mapRef.current?.flyTo({ center: [a.lon, a.lat], zoom: 14 })).catch(onAskCity).finally(() => setLocating(false)); };
  const areaName = area && !["your area", "near you", "unknown"].includes(area.area) ? area.area : "your patch";

  return (
    <div data-testid="pet-map-view" className="snap-map">
      <div ref={box} data-testid="map-canvas" style={{ position: "absolute", inset: 0 }} />
      {note === "places" && <div data-testid="map-places-loading" role="progressbar" aria-label="loading pet places" className="snap-bar"><i /></div>}
      <div className="snap-top">
        <button type="button" data-testid="map-filter-btn" aria-haspopup="dialog" aria-expanded={menu} onClick={() => setMenu((o) => !o)} className="btn btn-sm"><SlidersHorizontal size={15} />filter{off > 0 && <span data-testid="map-filter-count"> · {KINDS.length - off}/{KINDS.length}</span>}</button>
        <button type="button" data-testid="btn-view-cards" aria-label="back to pets" onClick={onCards} className="btn btn-sm ml-auto"><X size={15} />back to pets</button>
      </div>
      {menu && (
        <div data-testid="map-filters" role="group" aria-label="what to show on the map" className="snap-menu">
          {KINDS.map(([k, l]) => (
            <label key={k} className="snap-check">
              <input type="checkbox" data-testid={`map-filter-${k}`} checked={on[k]} onChange={() => setOn((o) => ({ ...o, [k]: !o[k] }))} />
              <span className="box"><Check size={13} strokeWidth={3} /></span>
              <span className={k === "pets" ? "key key-pet" : `key k-${k}`} aria-hidden="true" />
              <span>{l}</span>
            </label>
          ))}
        </div>
      )}
      <div className="snap-status">
        <span data-testid="near-you-area" className="snap-chip"><MapPin size={14} />{areaName}<button type="button" data-testid="btn-change-location" className="underline bg-transparent border-0 p-0 cursor-pointer text-inherit" onClick={onAskCity}>{area ? "change" : "set location"}</button></span>
        {note === "zoom" && <span data-testid="map-zoom-note" role="status" className="snap-chip">zoom in to see pet places</span>}
        {note === "failed" && <span data-testid="map-places-failed" role="status" className="snap-chip">places are napping <button type="button" data-testid="map-places-retry" className="underline bg-transparent border-0 p-0 cursor-pointer text-inherit" onClick={() => window.__mapRetry?.()}>retry</button></span>}
      </div>
      <button type="button" data-testid="map-locate-btn" aria-label="locate me" title="locate me" disabled={locating} onClick={locate} className="snap-locate"><LocateFixed size={20} /></button>
      {sel?.pet && <PetSheet pet={sel.pet} busy={busy} onAction={act} onClose={() => setSel(null)} />}
      {sel?.place && <PlaceSheet place={sel.place} here={area} allowed={allowed} onGate={onGate} onClose={() => setSel(null)} />}
    </div>
  );
};
