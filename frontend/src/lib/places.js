import { useEffect, useState } from "react";
import { http } from "./api";

export const KIND_LABEL = { cafe: "Pet-friendly café", vet: "Vet & pet clinic", park: "Park", shop: "Pet shop", groomer: "Groomer" };
export const osmLink = (p) => `https://www.openstreetmap.org/?mlat=${p.lat}&mlon=${p.lon}#map=17/${p.lat}/${p.lon}`;
// the map code is fetched only when someone goes for the map (hover warms it up)
export const loadMap = () => import("../components/SnapMap");

// parks + pet cafés around the area; one shared request that also warms the map's place cache.
// quiet retries after 3s, 10s and 7s more: only after ~20s without parks does the caller see a failure
const asks = new Map();
const WAITS = [3000, 10000, 7000];
const ask = (lat, lon, n = 0) => http.get("/nearby", { params: { lat, lon } }).then((r) => r.data).catch(() => ({ parks: [], cafes: [], failed: true }))
  .then((d) => (!d.parks.length && (d.pending || d.failed) && n < WAITS.length ? new Promise((ok) => setTimeout(ok, WAITS[n])).then(() => ask(lat, lon, n + 1)) : d));
export const useNearby = (area, tries = 0) => {
  const [data, setData] = useState(null);
  useEffect(() => {
    if (!area) return undefined;
    let alive = true;
    const key = `${area.lat},${area.lon},${tries}`;
    if (!asks.has(key)) asks.set(key, ask(area.lat, area.lon));
    setData(null);
    asks.get(key).then((d) => { if (alive) setData(d); if (d.failed || d.pending) asks.delete(key); });
    return () => { alive = false; };
  }, [area?.lat, area?.lon, tries]); // eslint-disable-line react-hooks/exhaustive-deps
  return data;
};
