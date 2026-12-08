import { useEffect, useMemo, useState } from "react";
import { MapContainer, TileLayer, Circle, Marker, Popup } from "react-leaflet";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Link } from "react-router-dom";
import { http, deviceId, imgSrc } from "../lib/api";
import { useTheme, getFilters } from "../lib/theme";
import { PawSpinner } from "./PetBits";

const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TINTS = ["#FFD3C2", "#FFE9A8", "#C9EFD8", "#CFE8FF"];

const petIcon = (p, i) => L.divIcon({
  className: "pet-bubble-icon",
  html: `<div class="pet-bubble" style="--t:${TINTS[i % 4]}"><img src="${imgSrc(p.photo_url)}" alt="" class="${p.cutout ? "cut" : ""}"/></div>`,
  iconSize: [52, 52], iconAnchor: [26, 26],
});
const SVG = {
  park: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#2A1F1C" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 3 6 12h3l-4 6h14l-4-6h3z"/><path d="M12 18v3"/></svg>',
  dog_park: '<svg viewBox="0 0 40 40" width="16" height="16" fill="#2A1F1C"><ellipse cx="20" cy="26" rx="8" ry="6.5"/><circle cx="10" cy="16" r="3.4"/><circle cx="16.5" cy="10" r="3.4"/><circle cx="23.5" cy="10" r="3.4"/><circle cx="30" cy="16" r="3.4"/></svg>',
  pet_spot: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#2A1F1C" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M12 21s-7-4.5-7-10a4 4 0 0 1 7-2.6A4 4 0 0 1 19 11c0 5.5-7 10-7 10z"/></svg>',
  cafe: '<svg viewBox="0 0 24 24" width="16" height="16" fill="none" stroke="#2A1F1C" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9h12v5a5 5 0 0 1-5 5H9a5 5 0 0 1-5-5z"/><path d="M16 10h2a2.5 2.5 0 0 1 0 5h-2M8 3v3M12 3v3"/></svg>',
};
const placeIcon = (kind) => L.divIcon({
  className: "place-icon",
  html: `<div class="place-pin ${kind}">${SVG[kind] || SVG.park}</div>`,
  iconSize: [30, 30], iconAnchor: [15, 15],
});

export const MapView = ({ area }) => {
  const theme = useTheme();
  const [data, setData] = useState(null);
  const [places, setPlaces] = useState([]);
  const [pstate, setPstate] = useState("loading");
  const [ptry, setPtry] = useState(0);
  const f = getFilters();
  useEffect(() => {
    setData(null);
    http.get("/map", { params: { device_id: deviceId(), lat: area.lat, lon: area.lon, radius: f.radius, ...(f.species ? { species: f.species } : {}) } })
      .then((r) => setData(r.data)).catch(() => setData({ pets: [] }));
  }, [area.lat, area.lon, f.radius, f.species]);
  useEffect(() => {
    let alive = true, timer;
    const ask = (n) => {
      if (n === 0) setPstate("loading");
      http.get("/places", { params: { lat: area.lat, lon: area.lon } }).then((r) => {
        if (!alive) return;
        if (r.data.pending && n < 8) { setPstate("loading"); timer = setTimeout(() => ask(n + 1), 8000); return; }
        if (r.data.failed || r.data.pending) { setPstate("failed"); return; }
        setPlaces(r.data.places); setPstate("ok");
      }).catch(() => { if (alive) { if (n < 2) timer = setTimeout(() => ask(n + 1), 5000); else setPstate("failed"); } });
    };
    ask(0);
    return () => { alive = false; clearTimeout(timer); };
  }, [area.lat, area.lon, ptry]);
  const zoom = f.radius <= 1 ? 15 : f.radius <= 5 ? 13 : f.radius <= 10 ? 12 : 11;
  const icons = useMemo(() => (data?.pets || []).map(petIcon), [data]);
  const t = theme === "dark" ? "dark" : "light";
  return (
    <div data-testid="pet-map-view" className={`relative h-full min-h-[440px] rounded-[30px] overflow-hidden shadow-soft map-${t}`}>
      <MapContainer center={[area.lat, area.lon]} zoom={zoom} scrollWheelZoom className="h-full w-full" attributionControl>
        <TileLayer url={OSM} maxZoom={19} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
        {(data?.pets || []).map((p, i) => (
          <Circle key={`c-${p.id}`} center={[p.lat, p.lon]} radius={p.radius_m} pathOptions={{ stroke: false, fillColor: TINTS[i % 4], fillOpacity: 0.45, className: "fuzzy-bubble" }} />
        ))}
        {(data?.pets || []).map((p, i) => (
          <Marker key={p.id} position={[p.lat, p.lon]} icon={icons[i]}>
            <Popup>
              <div className="text-center" data-testid={`map-pet-popup-${p.id}`}>
                <div className="f-display text-[18px]">{p.name}</div>
                <div className="text-[12px] font-bold">{p.species}{p.near ? ` · ${p.near}` : ""}{p.is_seed ? " · demo pet" : ""}</div>
                <Link to={`/pet/${p.id}`} className="text-[12px] font-black underline">view profile</Link>
              </div>
            </Popup>
          </Marker>
        ))}
        {places.filter((pl) => !["cafe", "pet_spot"].includes(pl.kind) || places.filter((x) => ["cafe", "pet_spot"].includes(x.kind)).length >= 2).map((pl) => (
          <Marker key={`p-${pl.name}`} position={[pl.lat, pl.lon]} icon={placeIcon(pl.kind)}>
            <Popup><div className="text-[13px] font-black">{pl.name}</div><div className="text-[11px] font-bold">{pl.kind === "cafe" ? "pet-friendly café" : pl.kind === "pet_spot" ? "pet spot" : pl.kind === "dog_park" ? "dog park" : "park"} · {pl.distance}</div></Popup>
          </Marker>
        ))}
      </MapContainer>
      {!data && <div className="absolute inset-0 z-[500] flex items-center justify-center bg-[var(--paper)]/60"><PawSpinner label="loading the map" /></div>}
      {pstate === "loading" && data && (
        <div data-testid="map-places-loading" role="status" className="absolute right-3 top-3 z-[500] flex items-center gap-2 bg-[var(--card)] rounded-full pl-3 pr-4 py-2 shadow-soft text-[12px] font-black">
          <PawSpinner size={12} label="sniffing out parks" />sniffing out parks…
        </div>
      )}
      {pstate === "failed" && (
        <div data-testid="map-places-failed" role="status" className="absolute right-3 top-3 z-[500] flex items-center gap-2 bg-[var(--card)] rounded-full pl-4 pr-1.5 py-1.5 shadow-soft text-[12px] font-black">
          parks are napping. try again in a bit
          <button data-testid="map-places-retry" onClick={() => setPtry((t) => t + 1)} className="pill min-h-[36px] text-[12px] bg-[var(--peach)]">retry</button>
        </div>
      )}
      <div data-testid="map-privacy-note" className="absolute left-3 bottom-3 z-[500] text-[11px] font-black bg-[var(--card)] rounded-full px-3 py-1.5 shadow-soft">bubbles are fuzzy ~500 m areas, never exact spots</div>
    </div>
  );
};
