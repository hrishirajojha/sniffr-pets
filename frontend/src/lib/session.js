import { useEffect, useState } from "react";
import { useAuth } from "@clerk/react";
import { toast } from "@/lib/toast";
import { http, deviceId, setAuth, api, getActivePet, setActivePet, isDemo } from "./api";
import { startRt, stopRt, onRt } from "./rt";
import { mergeHooks, ping } from "./hooks";

const short = (p) => ({ id: p.id, name: p.name, photo_url: p.photo_url, species: p.species, crop: p.crop, frame: p.frame });

let linkP = null;
// resolves once this device is linked to the signed-in human (null while signed out)
export const whenLinked = () => linkP;

// Links this device to the signed-in human and keeps the realtime socket alive.
export function SessionSync() {
  const { isLoaded, isSignedIn, getToken } = useAuth();
  useEffect(() => {
    if (!isLoaded) return;
    if (!isSignedIn) {
      setAuth(null); linkP = null;
      if (isDemo()) startRt(); else stopRt();
      return;
    }
    const ready = (async () => {
      const token = await getToken();
      const { data } = await http.post("/me/link", { device_id: deviceId() }, { headers: { Authorization: `Bearer ${token}` } });
      const old = localStorage.getItem("sniffr_device");
      localStorage.setItem("sniffr_device", data.owner_id);
      mergeHooks(old, data.owner_id).then(() => ping());
      const mine = data.pets || [], cur = getActivePet();
      if (mine.length && !mine.some((p) => p.id === cur?.id)) setActivePet(short(mine[0]));
      return data;
    })();
    linkP = ready.catch(() => null);
    setAuth(() => getToken(), linkP);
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

// the pet this human is using; "my pet" and the bone sticker go to its page, or to /create when there is none
export function useActivePet() {
  const [pet, setPet] = useState(getActivePet());
  useEffect(() => {
    const sync = () => setPet(getActivePet());
    window.addEventListener("sniffr:pet", sync);
    return () => window.removeEventListener("sniffr:pet", sync);
  }, []);
  return pet;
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
