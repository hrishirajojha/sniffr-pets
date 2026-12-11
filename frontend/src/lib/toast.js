import { toast as raw } from "sonner";

// toasts fired while the hero intro is running wait here until the stickers are up
const q = [];
let held = false;
const gate = (fn) => (...a) => (held ? void q.push(() => fn(...a)) : fn(...a));
export const toast = Object.assign(gate(raw), { success: gate(raw.success), error: gate(raw.error), custom: gate(raw.custom), loading: gate(raw.loading), dismiss: raw.dismiss });
export const holdToasts = (v) => { held = v; if (!v) q.splice(0).forEach((f) => f()); };
