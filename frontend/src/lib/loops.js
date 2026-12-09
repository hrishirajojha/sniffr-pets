// every animation loop the app owns is registered here, so pages can prove they stopped them
const live = new Map();

export const startLoop = (name, step) => {
  let id;
  const tick = (t) => { id = requestAnimationFrame(tick); live.set(name, id); step(t); };
  id = requestAnimationFrame(tick);
  live.set(name, id);
  return () => { cancelAnimationFrame(id); if (live.get(name) === id) live.delete(name); };
};

export const setLoop = (name, id) => (id == null ? live.delete(name) : live.set(name, id));
export const stopLoop = (name) => { if (live.has(name)) { cancelAnimationFrame(live.get(name)); live.delete(name); } };

const globes = new Set();
export const trackGlobe = (g) => { globes.add(g); return () => globes.delete(g); };

if (typeof window !== "undefined") window.__sniffrLoops = () => ({ loops: [...live.keys()], globes: globes.size });
