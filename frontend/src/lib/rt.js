import { wsUrl, getTokenNow, isDemo, deviceId } from "./api";

const subs = new Set();
let ws = null;
let retry = null;
let active = false;

export const onRt = (fn) => { subs.add(fn); return () => subs.delete(fn); };
export const rtOpen = () => ws?.readyState === 1;
export const rtSend = (obj) => { if (rtOpen()) ws.send(JSON.stringify(obj)); };

export async function startRt() {
  active = true;
  if (ws && ws.readyState <= 1) return;
  const token = await getTokenNow();
  if (!token && !isDemo()) return;
  const q = token ? `token=${encodeURIComponent(token)}` : `device=${deviceId()}`;
  try { ws = new WebSocket(`${wsUrl()}?${q}`); } catch { return; }
  ws.onmessage = (e) => { try { const d = JSON.parse(e.data); subs.forEach((fn) => fn(d)); } catch { /* ignore */ } };
  ws.onclose = () => { ws = null; clearTimeout(retry); if (active) retry = setTimeout(startRt, 3000); };
}

export function stopRt() { active = false; clearTimeout(retry); ws?.close(); ws = null; }
