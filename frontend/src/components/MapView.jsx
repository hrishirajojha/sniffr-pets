import { useEffect, useState } from "react";
import { MapContainer, TileLayer, Circle, Marker, Popup, useMap } from "react-leaflet";
import L from "../lib/leafletGlobal";
import "leaflet/dist/leaflet.css";
import "leaflet.markercluster";
import "leaflet.markercluster/dist/MarkerCluster.css";
import { useNavigate } from "react-router-dom";
import { http, deviceId, imgSrc, thumbSrc } from "../lib/api";
import { cropCss } from "../lib/crop";
import { useTheme, getFilters } from "../lib/theme";
import { PawSpinner } from "./PetBits";

const OSM = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const TINTS = ["#FFD3C2", "#FFE9A8", "#C9EFD8", "#CFE8FF"];
const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const css = (p) => { const c = cropCss(p.crop); return `object-position:${c.objectPosition || "50% 50%"};transform-origin:${c.transformOrigin || "50% 50%"};transform:${c.transform}`; };
const img = (p) => `<img src="${esc(thumbSrc(p.photo_url))}" alt="" width="48" height="48" loading="lazy" style="${css(p)}"/>`;

const petIcon = (p, i) => L.divIcon({
  className: "pet-bubble-icon",
  html: `<div class="pet-bubble" data-testid="map-pet-bubble-${esc(p.id)}" style="--t:${TINTS[i % 4]}">${img(p)}</div>`,
  iconSize: [52, 52], iconAnchor: [26, 26], popupAnchor: [0, -24],
});
const clusterIcon = (c) => {
  const pets = c.getAllChildMarkers().map((m) => m.options.pet);
  return L.divIcon({
    className: "pet-cluster-icon",
    html: `<div class="pet-cluster" data-testid="map-pet-cluster"><div class="pc-stk">${pets.slice(0, 3).map((p, k) => `<span style="--t:${TINTS[k]}">${img(p)}</span>`).join("")}</div><b>${pets.length}</b></div>`,
    iconSize: [66, 66], iconAnchor: [33, 33],
  });
};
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

const popupNode = (p, go) => {
  const el = document.createElement("div");
  el.className = "text-center";
  el.dataset.testid = `map-pet-popup-${p.id}`;
  el.innerHTML = `<div class="f-display text-[18px]">${esc(p.name)}</div><div class="text-[16px] font-bold">${esc(p.species)}${p.near ? ` · ${esc(p.near)}` : ""}${p.is_seed ? " · demo pet" : ""}</div><a href="/pet/${esc(p.id)}" class="btn-text" style="margin-top:8px">view profile</a>`;
  el.querySelector("a").addEventListener("click", (e) => { e.preventDefault(); go(`/pet/${p.id}`); });
  return el;
};

const PetCluster = ({ pets }) => {
  const map = useMap();
  const go = useNavigate();
  useEffect(() => {
    const g = L.markerClusterGroup({ showCoverageOnHover: false, maxClusterRadius: 60, spiderfyOnMaxZoom: true, iconCreateFunction: clusterIcon });
    pets.forEach((p, i) => g.addLayer(L.marker([p.lat, p.lon], { icon: petIcon(p, i), pet: p, title: p.name, alt: p.name }).bindPopup(popupNode(p, go))));
    map.addLayer(g);
    return () => { map.removeLayer(g); };
  }, [map, pets, go]);
  return null;
};

// wheel zoom only after the map is clicked/focused, Esc closes popups
const MapBehaviour = () => {
  const map = useMap();
  useEffect(() => {
    const on = () => map.scrollWheelZoom.enable();
    const off = () => map.scrollWheelZoom.disable();
    const key = (e) => { if (e.key === "Escape" && map.getContainer().querySelector(".leaflet-popup")) map.closePopup(); };
    map.on("click focus", on); map.on("blur mouseout", off);
    document.addEventListener("keydown", key);
    return () => { map.off("click focus", on); map.off("blur mouseout", off); document.removeEventListener("keydown", key); };
  }, [map]);
  return null;
};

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
  const pets = data?.pets || [];
  const spots = places.filter((x) => ["cafe", "pet_spot"].includes(x.kind)).length;
  const t = theme === "dark" ? "dark" : "light";
  const chip = "absolute left-1/2 -translate-x-1/2 top-3 z-[1000] max-w-[calc(100%-120px)] flex items-center gap-2 bg-[var(--surface)] rounded-full shadow-soft text-[16px] font-black whitespace-nowrap";
  return (
    <div data-testid="pet-map-view" className={`map-shell relative h-full min-h-[440px] rounded-[30px] shadow-soft map-${t}`}>
      <MapContainer center={[area.lat, area.lon]} zoom={zoom} scrollWheelZoom={false} className="h-full w-full" attributionControl>
        <TileLayer url={OSM} maxZoom={19} attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors' />
        <MapBehaviour />
        {pets.map((p, i) => (
          <Circle key={`c-${p.id}`} center={[p.lat, p.lon]} radius={p.radius_m} interactive={false} pathOptions={{ stroke: false, fillColor: TINTS[i % 4], fillOpacity: 0.45, className: "fuzzy-bubble" }} />
        ))}
        <PetCluster pets={pets} />
        {places.filter((pl) => !["cafe", "pet_spot"].includes(pl.kind) || spots >= 2).map((pl) => (
          <Marker key={`p-${pl.name}`} position={[pl.lat, pl.lon]} icon={placeIcon(pl.kind)} zIndexOffset={-1000}>
            <Popup><div className="text-[16px] font-black">{pl.name}</div><div className="text-[16px] font-bold">{pl.kind === "cafe" ? "pet-friendly café" : pl.kind === "pet_spot" ? "pet spot" : pl.kind === "dog_park" ? "dog park" : "park"} · {pl.distance}</div></Popup>
          </Marker>
        ))}
      </MapContainer>
      {!data && <div className="absolute inset-0 z-[1000] flex items-center justify-center bg-[var(--bg)]/60"><PawSpinner label="loading the map" /></div>}
      {pstate === "loading" && data && (
        <div data-testid="map-places-loading" role="status" className={`${chip} pl-3 pr-4 py-2`}>
          <PawSpinner size={12} label="sniffing out parks" />sniffing out parks…
        </div>
      )}
      {pstate === "failed" && (
        <div data-testid="map-places-failed" role="status" className={`${chip} pl-4 pr-1.5 py-1.5`}>
          <span className="truncate">parks are napping</span>
          <button data-testid="map-places-retry" onClick={() => setPtry((n) => n + 1)} className="btn-text">retry</button>
        </div>
      )}
      <div data-testid="map-privacy-note" className="absolute left-3 bottom-7 z-[1000] max-w-[calc(100%-24px)] text-[16px] font-black bg-[var(--surface)] rounded-full px-3 py-1.5 shadow-soft">bubbles are fuzzy ~500 m areas, never exact spots</div>
    </div>
  );
};
