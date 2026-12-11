import { useEffect, useState } from "react";
import { http, deviceId } from "../../lib/api";
import { getArea } from "../../lib/theme";

const KEY = "sniffr_near_count";
// real nearby count from an already-saved rough area; never asks for location
export const useNearCount = () => {
  const [n, setN] = useState(null);
  useEffect(() => {
    const a = getArea();
    if (!a?.lat) return undefined;
    const cell = `${Number(a.lat).toFixed(2)},${Number(a.lon).toFixed(2)}`;
    try { const c = JSON.parse(localStorage.getItem(KEY) || "null"); if (c && c.cell === cell && Date.now() - c.t < 600000) { setN(c.n); return undefined; } } catch { /* refetch */ }
    let live = true;
    const timeout = new Promise((_, rej) => setTimeout(() => rej(new Error("slow")), 1500));
    Promise.race([http.get("/map", { params: { device_id: deviceId(), lat: a.lat, lon: a.lon, radius: 3 } }), timeout])
      .then(({ data }) => { const c = data?.pets?.length || 0; localStorage.setItem(KEY, JSON.stringify({ n: c, t: Date.now(), cell })); if (live) setN(c); })
      .catch(() => {});
    return () => { live = false; };
  }, []);
  return n != null && n >= 5 ? (n > 99 ? "99+" : String(n)) : null;
};
