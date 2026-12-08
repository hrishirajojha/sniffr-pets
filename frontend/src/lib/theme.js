import { useEffect, useState } from "react";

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
export const askArea = () => new Promise((res, rej) => {
  if (!navigator.geolocation) return rej(new Error("no geolocation"));
  navigator.geolocation.getCurrentPosition((p) => {
    const a = { lat: Math.round(p.coords.latitude * 100) / 100, lon: Math.round(p.coords.longitude * 100) / 100 };
    localStorage.setItem(AREA, JSON.stringify(a)); res(a);
  }, rej, { maximumAge: 3600000, timeout: 12000 });
});
