import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { toast } from "sonner";
import { http, deviceId, setAuth, api, getActivePet, setActivePet, isDemo } from "./api";
import { startRt, stopRt, onRt } from "./rt";
import { mergeHooks, ping } from "./hooks";

const short = (p) => ({ id: p.id, name: p.name, photo_url: p.photo_url, cutout: p.cutout, species: p.species, crop: p.crop, frame: p.frame });

// Links this device to the signed-in human and keeps the realtime socket alive.
export function SessionSync() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setAuth(null);
      if (isDemo()) startRt(); else stopRt();
      return;
    }
    const ready = (async () => {
      const token = await getToken();
      const { data } = await http.post("/me/link", { device_id: deviceId() }, { headers: { Authorization: `Bearer ${token}` } });
      const old = localStorage.getItem("sniffr_device");
      localStorage.setItem("sniffr_device", data.owner_id);
      mergeHooks(old, data.owner_id).then(() => ping());
      if (!getActivePet() && data.pets?.length) setActivePet(short(data.pets[0]));
      return data;
    })();
    setAuth(() => getToken(), ready.catch(() => null));
    ready.then(async () => {
      startRt();
      const { data: me } = await api.get("/me");
      if (me.notices?.length) {
        me.notices.forEach((n) => toast(n.text, { duration: 10000 }));
        api.post("/me/notices/read");
      }
    }).catch(() => {});
  }, [isLoaded, isSignedIn, getToken]);
  return null;
}

export function useSignedIn() {
  const { isLoaded, isSignedIn } = useAuth();
  return { loaded: isLoaded, signedIn: !!isSignedIn };
}

export function useBadge() {
  const [n, setN] = useState(0);
  useEffect(() => {
    const load = () => http.get("/inbox/badge", { params: { device_id: deviceId() } }).then((r) => setN(r.data.count)).catch(() => {});
    load();
    const t = setInterval(load, 20000);
    const off = onRt((e) => ["message", "match", "seen"].includes(e.type) && load());
    return () => { clearInterval(t); off(); };
  }, []);
  return n;
}
