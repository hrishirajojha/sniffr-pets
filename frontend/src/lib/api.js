import axios from "axios";

const BACKEND = process.env.REACT_APP_BACKEND_URL;
export const http = axios.create({ baseURL: `${BACKEND}/api` });
export const EMERGENT_URL = "https://app.emergent.sh/?utm_source=viral_build&utm_medium=organic_viral_build";

export const deviceId = () => {
  let id = localStorage.getItem("sniffr_device");
  if (!id) {
    id = (crypto.randomUUID ? crypto.randomUUID() : `${Date.now()}-${Math.random()}`).replace(/[^a-z0-9]/gi, "");
    localStorage.setItem("sniffr_device", id);
  }
  return id;
};

export const getActivePet = () => {
  try { return JSON.parse(localStorage.getItem("sniffr_active_pet") || "null"); } catch { return null; }
};
export const setActivePet = (pet) => localStorage.setItem("sniffr_active_pet", JSON.stringify(pet));

export const imgSrc = (u) => (u && u.startsWith("/api") ? `${BACKEND}${u}` : u);
export const petLink = (id) => `${window.location.origin}/pet/${id}`;

export const hashNum = (s = "") => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
export const tilt = (s, max = 3) => ((hashNum(s) % (max * 20)) / 10 - max).toFixed(1);

export const SPECIES = ["dog", "cat", "rabbit", "bird", "fish", "reptile", "other"];
export const TRAITS = ["zoomies at 3am", "steals socks", "professional napper", "scared of cucumbers", "barks at the delivery guy",
  "loves car rides", "judges you silently", "extremely food motivated", "sleeps on your face", "emotionally attached to one toy",
  "hates baths", "cuddle monster"];
export const LOOKING = ["playdate", "nap buddy", "partner in crime", "treat-sharing", "situationship"];

export const isBhalu = () => localStorage.getItem("sniffr_bhalu") === "1";
export const setBhalu = (on) => localStorage.setItem("sniffr_bhalu", on ? "1" : "0");

let deckCache = null;
export const prefetchDeck = () => {
  if (!deckCache) deckCache = http.get("/deck", { params: { device_id: deviceId(), ...(isBhalu() ? { pack: "desi" } : {}) } }).then((r) => r.data).catch(() => { deckCache = null; return []; });
  return deckCache;
};
export const takeDeck = () => { const p = prefetchDeck(); deckCache = null; return p; };

export const errMsg = (e, fallback = "something went sideways. try again.") => e?.response?.data?.detail && typeof e.response.data.detail === "string" ? e.response.data.detail : fallback;
