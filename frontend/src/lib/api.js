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
export const setActivePet = (pet) => { localStorage.setItem("sniffr_active_pet", JSON.stringify(pet)); window.dispatchEvent(new Event("sniffr:pet")); };

export const imgSrc = (u) => (u && u.startsWith("/api") ? `${BACKEND}${u}` : u);
// ~400px version for cards, lists and markers; the full photo is only for the big profile frame
export const thumbSrc = (u) => (!u ? u : u.startsWith("/api/files/") ? `${BACKEND}${u}?w=400` : /images\.(unsplash|pexels)\.com/.test(u) ? u.replace(/([?&])w=\d+/, "$1w=400") : u);
export const petLink = (id) => `${window.location.origin}/pet/${id}`;

export const hashNum = (s = "") => [...String(s)].reduce((a, c) => (a * 31 + c.charCodeAt(0)) >>> 0, 7);
export const tilt = (s, max = 3) => ((hashNum(s) % (max * 20)) / 10 - max).toFixed(1);

export const SPECIES = ["dog", "cat", "rabbit", "bird", "fish", "reptile", "other"];
export const TRAITS = ["zoomies at 3am", "steals socks", "professional napper", "scared of cucumbers", "barks at the delivery guy",
  "loves car rides", "judges you silently", "extremely food motivated", "sleeps on your face", "emotionally attached to one toy",
  "hates baths", "cuddle monster"];
export const LOOKING = ["playdate", "nap buddy", "partner in crime", "treat-sharing", "situationship"];

// url flags: ?demo=1 creator mode, ?pack=india regional pack
(() => {
  const q = new URLSearchParams(window.location.search);
  if (q.get("demo") === "1") localStorage.setItem("sniffr_demo", "1");
  if (q.get("demo") === "0") localStorage.removeItem("sniffr_demo");
  if (q.get("pack")) localStorage.setItem("sniffr_pack", q.get("pack"));
  if (!localStorage.getItem("sniffr_pack")) {
    const tz = Intl.DateTimeFormat().resolvedOptions().timeZone || "";
    localStorage.setItem("sniffr_pack", ["Asia/Kolkata", "Asia/Calcutta"].includes(tz) ? "india" : "none");
    localStorage.setItem("sniffr_pack_auto", "1");
  }
})();
export const isDemo = () => localStorage.getItem("sniffr_demo") === "1";
export const getPack = () => { const p = localStorage.getItem("sniffr_pack"); return p && p !== "none" ? p : ""; };
export const setPack = (k) => { localStorage.setItem("sniffr_pack", k || "none"); localStorage.removeItem("sniffr_pack_auto"); };
export const packParam = () => (getPack() ? { pack: getPack() } : {});

let tokenGetter = null;
let linkReady = Promise.resolve();
export const setAuth = (getter, ready) => { tokenGetter = getter; linkReady = ready || Promise.resolve(); };
export const getTokenNow = async () => (tokenGetter ? tokenGetter().catch(() => null) : null);
export const authHeaders = async () => {
  const t = await getTokenNow();
  if (t) { await linkReady; return { Authorization: `Bearer ${await getTokenNow()}` }; }
  if (isDemo()) return { "X-Demo-Device": deviceId() };
  return {};
};
export const api = {
  get: async (u, cfg = {}) => http.get(u, { ...cfg, headers: { ...(cfg.headers || {}), ...(await authHeaders()) } }),
  post: async (u, d, cfg = {}) => http.post(u, d, { ...cfg, headers: { ...(cfg.headers || {}), ...(await authHeaders()) } }),
  patch: async (u, d) => http.patch(u, d, { headers: await authHeaders() }),
};
export const ev = (name, channel = "") => http.post("/events", { name, channel }).catch(() => {});
export const shareLink = (kind, id) => `${BACKEND}/api/share/${kind}/${id}`;
export const wsUrl = () => BACKEND.replace(/^http/, "ws") + "/api/ws";

let deckCache = null;
export const geoParamsRef = { fn: () => ({}) };
export const prefetchDeck = () => {
  if (!deckCache) deckCache = http.get("/deck", { params: { device_id: deviceId(), ...packParam(), ...geoParamsRef.fn() } }).then((r) => r.data).catch(() => { deckCache = null; return []; });
  return deckCache;
};
export const takeDeck = () => { const p = prefetchDeck(); deckCache = null; return p; };

export const errMsg = (e, fallback = "something went sideways. try again.") => e?.response?.data?.detail && typeof e.response.data.detail === "string" ? e.response.data.detail : fallback;
