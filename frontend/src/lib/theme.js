import { useEffect, useState } from "react";
import { http, getActivePet, deviceId, geoParamsRef } from "./api";

const KEY = "sniffr_theme";
const sys = () => (window.matchMedia?.("(prefers-color-scheme: dark)").matches ? "dark" : "light");
export const currentTheme = () => localStorage.getItem(KEY) || sys();
const apply = (t) => { document.documentElement.dataset.theme = t; document.documentElement.style.colorScheme = t; window.dispatchEvent(new CustomEvent("sniffr-theme", { detail: t })); };
export const initTheme = () => {
  apply(currentTheme());
  window.matchMedia?.("(prefers-color-scheme: dark)").addEventListener?.("change", () => { if (!localStorage.getItem(KEY)) apply(sys()); });
};

export const setTheme = (t) => {
  localStorage.setItem(KEY, t);
  const run = () => apply(t);
  if (document.startViewTransition && !window.matchMedia("(prefers-reduced-motion: reduce)").matches) document.startViewTransition(run);
  else run();
};

export const useTheme = () => {
  const [t, setT] = useState(currentTheme());
  useEffect(() => { const on = (e) => setT(e.detail); window.addEventListener("sniffr-theme", on); return () => window.removeEventListener("sniffr-theme", on); }, []);
  return t;
};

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

if (typeof window !== "undefined") window.__sniffrSetTheme = setTheme;
