import { useEffect, useState } from "react";
import { http, getActivePet, deviceId, geoParamsRef } from "./api";

// light only: dark mode was removed with the print-magazine redesign
export const currentTheme = () => "light";
export const initTheme = () => { document.documentElement.dataset.theme = "light"; };
export const setTheme = () => {};
export const useTheme = () => "light";

const AREA = "sniffr_area";
export const getArea = () => { try { return JSON.parse(localStorage.getItem(AREA)); } catch { return null; } };
export const locateBy = async (body) => {
  const { data } = await http.post("/locate", body);
  localStorage.setItem(AREA, JSON.stringify(data));
  if (localStorage.getItem("sniffr_pack") === null || localStorage.getItem("sniffr_pack_auto") === "1") {
    localStorage.setItem("sniffr_pack", data.country === "IN" ? "india" : "none");
    localStorage.setItem("sniffr_pack_auto", "1");
  }
  const me = getActivePet();
  if (me?.id) http.post(`/pets/${me.id}/settings`, { device_id: deviceId(), lat: data.lat, lon: data.lon, area: data.area, country: data.country }).catch(() => {});
  window.dispatchEvent(new CustomEvent("sniffr-area", { detail: data }));
  return data;
};
export const askArea = () => new Promise((res, rej) => {
  if (!navigator.geolocation) return rej(new Error("no geolocation"));
  navigator.geolocation.getCurrentPosition((p) => {
    const lat = Math.round(p.coords.latitude * 100) / 100, lon = Math.round(p.coords.longitude * 100) / 100;
    fetch(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`).then((r) => r.json())
      .then((j) => ({ area_hint: (j.locality || j.city || j.principalSubdivision || "").slice(0, 80) || undefined, country_hint: j.countryCode || undefined }))
      .catch(() => ({}))
      .then((hint) => locateBy({ lat, lon, ...hint }).then(res, rej));
  }, rej, { maximumAge: 3600000, timeout: 12000 });
});
export const useArea = () => {
  const [a, setA] = useState(getArea());
  useEffect(() => { const on = (e) => setA(e.detail); window.addEventListener("sniffr-area", on); return () => window.removeEventListener("sniffr-area", on); }, []);
  return a;
};

const FKEY = "sniffr_filters";
export const RADII = [[1, "1 km"], [5, "5 km"], [10, "10 km"], [25, "25 km"], [30, "my whole city"]];
export const getFilters = () => { try { return { radius: 30, species: "", looking: "", ...JSON.parse(localStorage.getItem(FKEY) || "{}") }; } catch { return { radius: 30, species: "", looking: "" }; } };
export const setFilters = (f) => localStorage.setItem(FKEY, JSON.stringify(f));
export const deckGeoParams = () => {
  const a = getArea(); const f = getFilters();
  return { ...(a ? { lat: a.lat, lon: a.lon, radius: f.radius } : {}), ...(f.species ? { species: f.species } : {}), ...(f.looking ? { looking: f.looking } : {}) };
};

geoParamsRef.fn = deckGeoParams;
