import { toast } from "@/lib/toast";
import { http, deviceId } from "./api";

export const localDate = () => {
  const fake = localStorage.getItem("sniffr_fake_date");
  if (fake) return fake;
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
};
export const niceDate = () => new Date(`${localDate()}T12:00:00`).toLocaleDateString("en-GB", { day: "numeric", month: "short" });

export const getHooks = () => { try { return JSON.parse(localStorage.getItem("sniffr_treats") || "null") || { treats: 0, streak: 0, badges: [], all: [] }; } catch { return { treats: 0, streak: 0, badges: [], all: [] }; } };

const badgeToast = (b) => toast.custom(() => (
  <div data-testid="badge-toast" className="toast-kraft w-[320px] mx-auto"><img src={`/art/${b.art}.png`} alt="" className="w-12 h-12 object-contain shrink-0" /><span><span className="kicker block">New sticker</span>{b.name}</span></div>
), { duration: 3000, unstyled: true });

export const badgeNote = (key) => badgeToast(getHooks().all?.find((x) => x.key === key) || { art: `badge-${key}`, name: key.replace(/-/g, " ").replace(/^./, (c) => c.toUpperCase()) });

// one treat per calendar day with an action (sniff, chat, profile edit); also re-checks badges
export const ping = async (action) => {
  try {
    const { data } = await http.post("/hooks/ping", { device_id: deviceId(), date: localDate(), ...(action ? { action } : {}) });
    localStorage.setItem("sniffr_treats", JSON.stringify(data));
    window.dispatchEvent(new CustomEvent("sniffr-treats", { detail: data }));
    data.new.forEach((k) => { const b = data.all.find((x) => x.key === k); if (b) badgeToast(b); });
    return data;
  } catch { return getHooks(); }
};
export const mergeHooks = (src, dst) => (src && dst && src !== dst ? http.post("/hooks/merge", { src, dst }).catch(() => {}) : Promise.resolve());
