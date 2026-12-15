import { memo, useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe from "react-globe.gl";
import * as THREE from "three";
import { useTheme } from "../lib/theme";
import { hashNum } from "../lib/api";
import { startLoop, setLoop, stopLoop, trackGlobe } from "../lib/loops";
import { softwareGL } from "./globeBeads";
import { paintGlobe, fitAltitude } from "./globePaint";

const CLEAR = "rgba(0,0,0,0)";

const FIX = { France: "FR", Norway: "NO", Kosovo: "XK" };
export const ccOf = (f) => (f.properties.ISO_A2 !== "-99" ? f.properties.ISO_A2 : FIX[f.properties.ADMIN] || f.properties.ISO_A3);
const PAW = '<svg viewBox="0 0 40 40" width="13" height="13" fill="#D27E60" style="display:inline;vertical-align:-2px"><ellipse cx="20" cy="26" rx="8" ry="6.5"/><circle cx="10" cy="16" r="3.4"/><circle cx="16.5" cy="10" r="3.4"/><circle cx="23.5" cy="10" r="3.4"/><circle cx="30" cy="16" r="3.4"/></svg>';
const MOBILE = typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || window.innerWidth < 768);

export const centroid = (f) => {
  const pts = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : [...f.geometry.coordinates]).sort((a, b) => b[0].length - a[0].length)[0][0];
  const lng = pts.reduce((s, p) => s + p[0], 0) / pts.length, lat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return { lat, lng };
};

// light ocean: pastel day side #BFDDF5 fading to #A9CFEE on the night side, never grey
const hex = (h) => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const OCEAN = { light: ["#DCE6EC", "#CDDAE1"], dark: ["#DCE6EC", "#CDDAE1"] };
const SAGE = "#C6D4B4", SAGE_2 = "#A9BC97", SAGE_3 = "#8FA37B";
const face = (p) => `/art/face-${p.species === "cat" ? `cat-0${1 + (hashNum(p.id) % 4)}` : `dog-0${1 + (hashNum(p.id) % 8)}`}.png`;
const ATMO = { light: "#BDEFF2", dark: "#6FE0E8" };
// free the GPU side once a globe leaves the page (kapsule's destructor already empties the scene)
const release = (g, material) => {
  try {
    g.pauseAnimation();
    material?.dispose();
    const r = g.renderer();
    setTimeout(() => { r.dispose(); r.forceContextLoss(); }, 0);
  } catch { /* already destroyed */ }
};

// one cancellable camera flight; the newest call always wins
export const activity = { until: 0 };
const bump = (ms) => { activity.until = Math.max(activity.until, performance.now() + ms); };
export const flyTo = (g, to, ms = 900) => {
  stopLoop("globe-flight");
  if (!g) return;
  g.controls().autoRotate = false;
  const from = g.pointOfView();
  const dl = ((to.lng - from.lng + 540) % 360) - 180;
  const t0 = performance.now();
  bump(ms + 300);
  const step = (now) => {
    const k = Math.min(1, (now - t0) / ms), e = 1 - (1 - k) ** 3;
    g.pointOfView({ lat: from.lat + (to.lat - from.lat) * e, lng: from.lng + dl * e, altitude: from.altitude + ((to.altitude ?? from.altitude) - from.altitude) * e }, 0);
    setLoop("globe-flight", k < 1 ? requestAnimationFrame(step) : null);
  };
  setLoop("globe-flight", requestAnimationFrame(step));
};

// merge country pins that would overlap at the current zoom into one cluster bubble
const near = (p, q, thr) => Math.hypot((((p.lng - q.lng + 540) % 360) - 180) * Math.cos(((p.lat + q.lat) / 2) * Math.PI / 180), p.lat - q.lat) < thr;
const cluster = (pins, thr) => {
  const groups = [];
  pins.forEach((p) => { const g = groups.find((gr) => gr.some((q) => near(p, q, thr))); if (g) g.push(p); else groups.push([p]); });
  for (let pass = 0; pass < 2; pass++) for (let a = 0; a < groups.length; a++) for (let b = groups.length - 1; b > a; b--) {
    const t = groups[a].length > 1 || groups[b].length > 1 ? thr * 1.7 : thr; // cluster bubbles are wider than pins
    if (groups[b].some((p) => groups[a].some((q) => near(p, q, t)))) { groups[a].push(...groups[b]); groups.splice(b, 1); }
  }
  return groups.map((g) => (g.length === 1 ? g[0] : { lat: g.reduce((t, p) => t + p.lat, 0) / g.length, lng: g.reduce((t, p) => t + p.lng, 0) / g.length, group: g }));
};

// full fps only while something moves; 30fps while idly auto-rotating; nothing when static or hidden
const useRenderBudget = (globeRef, box, ready) => {
  useEffect(() => {
    const g = globeRef.current;
    if (!g || !ready) return undefined;
    const c = g.controls();
    let down = false, last = 0, cost = 0;
    const el = box.current;
    const on = () => { down = true; bump(1200); };
    const off = () => { if (!down) return; down = false; bump(1200); }; // a tap elsewhere on the page must not wake the globe
    const poke = () => bump(400);
    const wheel = () => bump(800);
    el.addEventListener("pointerdown", on); window.addEventListener("pointerup", off);
    el.addEventListener("pointermove", poke); el.addEventListener("wheel", wheel, { passive: true });
    const loop = (now) => {
      if (down || now < activity.until) { g.resumeAnimation(); return; }
      g.pauseAnimation();
      // nothing moves while the globe is not spinning, so no idle frames are drawn at all (keeps taps elsewhere instant)
      if (!c.autoRotate) return;
      // slow GPUs: idle frames take at most ~20% of the time, so taps never queue behind renders
      const gap = c.autoRotate ? Math.max(33, cost * 4) : Math.max(70, cost * 4);
      if (now - last >= gap) { last = now; const t0 = performance.now(); g.resumeAnimation(); g.pauseAnimation(); cost = cost * 0.7 + (performance.now() - t0) * 0.3; }
    };
    let stop = startLoop("globe-budget", loop);
    // hidden tab: stop every loop (ours + the globe's own), restart when visible again
    const vis = () => {
      if (document.hidden) { stop(); stopLoop("globe-flight"); g.pauseAnimation(); }
      else { stop(); stop = startLoop("globe-budget", loop); }
    };
    document.addEventListener("visibilitychange", vis);
    return () => { stop(); document.removeEventListener("visibilitychange", vis); el.removeEventListener("pointerdown", on); window.removeEventListener("pointerup", off); el.removeEventListener("pointermove", poke); el.removeEventListener("wheel", wheel);
      stopLoop("globe-flight");
      g.pauseAnimation(); };
  }, [ready]); // eslint-disable-line react-hooks/exhaustive-deps
};

const pinEl = (d, g, onPick) => {
  const wrap = document.createElement("div");
  wrap.style.pointerEvents = "auto";
  const el = document.createElement("button");
  if (d.group) {
    const total = d.group.reduce((t, p) => t + p.s.pets, 0);
    el.className = "globe-cluster"; el.dataset.testid = `globe-cluster-${d.group.map((p) => p.s.cc).join("-")}`;
    el.setAttribute("aria-label", `${d.group.map((p) => p.f.properties.NAME).join(", ")}: ${total} pets. zoom in`);
    el.innerHTML = `${d.group.slice(0, 3).map((p) => `<img src="${face(p.s.pin)}" alt=""/>`).join("")}<b>${total}</b>`;
    el.onclick = (ev) => { ev.stopPropagation(); flyTo(g(), { lat: d.lat, lng: d.lng, altitude: Math.max(0.5, g().pointOfView().altitude * 0.4) }, 800); };
  } else {
    el.className = "globe-pin"; el.setAttribute("aria-label", `${d.f.properties.NAME}, ${d.s.pets} pets`); el.dataset.testid = `globe-pin-${d.s.cc}`;
    el.innerHTML = `<img src="${face(d.s.pin)}" alt=""/><span>${d.s.pets}</span>`;
    el.onclick = (ev) => { ev.stopPropagation(); onPick(d.f); };
  }
  wrap.appendChild(el);
  return wrap;
};

const NO_TOP = [];
export const WorldGlobe = memo(({ stats, onPick, selected, globeRef, width, height, onReady, top = NO_TOP, fit }) => {
  const dark = useTheme() === "dark";
  const [geo, setGeo] = useState([]);
  const [hover, setHover] = useState(null);
  const [kbd, setKbd] = useState(null);
  const [ready, setReady] = useState(false);
  const box = useRef(null);
  const beads = useRef(null);
  useEffect(() => { fetch("/data/countries-110m.geojson").then((r) => r.json()).then((d) => setGeo(d.features.filter((f) => f.properties.ISO_A3 !== "ATA"))); }, []);
  const byCc = useMemo(() => Object.fromEntries((stats || []).map((s) => [s.cc, s])), [stats]);
  const [alt, setAlt] = useState(2.5);
  const base = useMemo(() => geo.filter((f) => byCc[ccOf(f)]?.pin).map((f) => ({ ...centroid(f), f, s: byCc[ccOf(f)] })), [geo, byCc]);
  const pins = useMemo(() => cluster(base, 4.6 * alt * Math.max(1, 620 / Math.min(width, height))), [base, alt, width, height]);
  // one material + one atmosphere for both themes: a theme switch only swaps colours, nothing is rebuilt or recompiled
  const topKey = top.join(",");
  const material = useMemo(() => (geo.length ? paintGlobe(geo, topKey.split(","), ccOf) : new THREE.MeshBasicMaterial({ color: "#BFD8E6" })), [geo, topKey]);
  const zoomed = useRef(false);
  useEffect(() => {
    bump(600);
  }, [dark, ready, material]); // eslint-disable-line react-hooks/exhaustive-deps
  // by default the whole globe sits inside the panel with room around it; a zoom by hand is kept
  useEffect(() => {
    if (!ready || zoomed.current || !g()) return;
    const a = fitAltitude(width, height, fit);
    g().pointOfView({ altitude: a }, 0); setAlt(Math.round(a * 4) / 4); bump(600);
  }, [ready, width, height, fit]); // eslint-disable-line react-hooks/exhaustive-deps
  const g = () => globeRef.current;

  useEffect(() => {
    if (!g() || !geo.length) return undefined;
    const c = g().controls();
    c.autoRotate = false; c.autoRotateSpeed = 0.35; c.enableDamping = true;
    g().renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    const stop = () => { c.autoRotate = false; };
    const byHand = () => { zoomed.current = true; };
    const rim = new THREE.Mesh(new THREE.SphereGeometry(100.9, 64, 40), new THREE.MeshBasicMaterial({ color: "#F6F0E4", side: THREE.BackSide }));
    g().scene().add(rim);
    const el = box.current;
    el.addEventListener("pointerdown", stop); el.addEventListener("wheel", stop, { passive: true }); el.addEventListener("wheel", byHand, { passive: true }); el.addEventListener("touchmove", byHand, { passive: true });
    const inst = g();
    const build = (count, glow) => { beads.current?.dispose(); beads.current = null; box.current?.setAttribute("data-glow", "off"); };
    const soft = softwareGL(inst.renderer());
    if (soft) box.current?.setAttribute("data-beads", "low");
    const forceGlow = /[?&]glow=1/.test(window.location.search);
    build(soft ? 6000 : MOBILE ? 12000 : 40000, soft && !forceGlow ? 0 : MOBILE || soft ? 450 : 1400);
    setReady(true); onReady?.();
    // low-end probe: if a frame costs too much, drop to 6k beads and no glow
    const probe = setTimeout(() => {
      const t0 = performance.now();
      for (let i = 0; i < 3; i++) { inst.resumeAnimation(); inst.pauseAnimation(); }
      if (!soft && !forceGlow && (performance.now() - t0) / 3 > 24) { build(6000, 0); box.current?.setAttribute("data-beads", "low"); }
    }, 1800);
    const untrack = trackGlobe(inst);
    return () => { clearTimeout(probe); el.removeEventListener("pointerdown", stop); el.removeEventListener("wheel", stop); el.removeEventListener("wheel", byHand); el.removeEventListener("touchmove", byHand); untrack(); beads.current?.dispose(); beads.current = null; release(inst, material); };
  }, [geo.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useRenderBudget(globeRef, box, ready);
  useEffect(() => {
    beads.current?.setHover(hover ? ccOf(hover) : kbd ? ccOf(kbd) : null);
    beads.current?.setSel(selected || null);
    bump(600);
  }, [hover, kbd, selected, ready]);
  useEffect(() => { bump(1500); }, [pins, width, height]);
  const pickRef = useRef(onPick);
  pickRef.current = onPick;
  const htmlEl = useCallback((d) => pinEl(d, g, (f) => pickRef.current(f)), []); // eslint-disable-line react-hooks/exhaustive-deps

  const nearest = (pov) => geo.reduce((best, f) => { const c = centroid(f); const d = (c.lat - pov.lat) ** 2 + (((c.lng - pov.lng + 540) % 360) - 180) ** 2; return !best || d < best.d ? { f, d } : best; }, null)?.f;
  const onKey = (e) => {
    const pov = g().pointOfView();
    const step = { ArrowLeft: [0, -12], ArrowRight: [0, 12], ArrowUp: [10, 0], ArrowDown: [-10, 0] }[e.key];
    if (step) {
      e.preventDefault();
      const next = { lat: Math.max(-70, Math.min(70, pov.lat + step[0])), lng: pov.lng + step[1], altitude: pov.altitude };
      flyTo(g(), next, 400); setKbd(nearest(next));
    } else if (e.key === "Enter") {
      const f = kbd || nearest(pov);
      if (f) onPick(f);
    }
  };
  const capColor = (f) => { const c = ccOf(f); return c === selected ? "rgba(210,126,96,.4)" : (hover && ccOf(hover) === c) || (kbd && ccOf(kbd) === c) ? "rgba(255,255,255,.4)" : CLEAR; };
  const label = (f) => { const s = byCc[ccOf(f)]; return `<div class="globe-tip">${f.properties.NAME} · ${s?.pets || 0} pets${s?.score ? ` · cutest score ${Number(s.score).toFixed(1)} ${PAW}` : ""}</div>`; };

  return (
    <div ref={box} data-testid="world-globe" tabIndex={0} role="application" aria-label={`world globe. arrow keys rotate, enter opens ${kbd ? kbd.properties.NAME : "the country in view"}`} onKeyDown={onKey}
      className="globe-box relative rounded-[30px]" data-beads="full" style={{ width, height }}>
      <span className="globe-float-shadow" aria-hidden="true" />
      <Globe ref={globeRef} width={width} height={height} backgroundColor="rgba(0,0,0,0)" globeMaterial={material} showAtmosphere={false}
        rendererConfig={{ antialias: !MOBILE, powerPreference: "high-performance", preserveDrawingBuffer: true }}
        polygonsData={geo} polygonsTransitionDuration={MOBILE ? 0 : 250} polygonCapCurvatureResolution={MOBILE ? 12 : 5}
        polygonAltitude={0.006} polygonCapColor={capColor} polygonSideColor={() => CLEAR} polygonStrokeColor={() => CLEAR}
        polygonLabel={label} onPolygonHover={setHover} onPolygonClick={(f, ev) => { if (!ev?.target?.closest?.(".globe-pin,.globe-cluster")) onPick(f); }}
        onZoom={(pov) => setAlt(Math.round(pov.altitude * 4) / 4)}
        htmlElementsData={pins} htmlAltitude={0.06} htmlElement={htmlEl} />
    </div>
  );
});

// off-screen globe used only for the share card: centred on the country, country in coral
export const SnapGlobe = ({ features, cc, onSnap }) => {
  const ref = useRef(null);
  const [mounted, setMounted] = useState(false);
  // mount the hidden globe only after the share sheet has painted
  useEffect(() => {
    const t = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(() => setMounted(true), { timeout: 600 }) : setMounted(true)), 120);
    return () => clearTimeout(t);
  }, []);
  const material = useMemo(() => paintGlobe(features, [], ccOf), [features]);
  useEffect(() => () => material.dispose(), [material]);
  const f = features.find((x) => ccOf(x) === cc);
  useEffect(() => {
    if (!f) { onSnap(null); return undefined; }
    let t, untrack, inst, bd;
    const go = () => {
      const c = centroid(f);
      ref.current?.pointOfView({ ...c, altitude: 1.7 }, 0);
      bd = null;
      bd?.setSel(cc);
      t = setTimeout(async () => { await document.fonts.ready; try { onSnap(ref.current.renderer().domElement.toDataURL("image/png")); } catch { onSnap(null); } }, 1200);
      untrack = trackGlobe(ref.current);
      inst = ref.current;
    };
    if (!mounted) return undefined;
    const wait = setInterval(() => { if (ref.current) { clearInterval(wait); go(); } }, 50);
    return () => { clearInterval(wait); clearTimeout(t); untrack?.(); bd?.dispose(); if (inst) release(inst); };
  }, [cc, mounted]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div aria-hidden="true" data-testid="share-globe-offscreen" style={{ position: "fixed", left: -10000, top: 0, width: 480, height: 480, pointerEvents: "none" }}>
      {mounted && <Globe ref={ref} width={480} height={480} backgroundColor="rgba(0,0,0,0)" globeMaterial={material} showAtmosphere={false}
        rendererConfig={{ preserveDrawingBuffer: true, antialias: true }}
        polygonsData={features} polygonsTransitionDuration={0}
        polygonAltitude={0.006} polygonCapColor={(x) => (ccOf(x) === cc ? "rgba(210,126,96,.75)" : CLEAR)} polygonSideColor={() => CLEAR} polygonStrokeColor={() => CLEAR} />}
    </div>
  );
};

const STILL = (() => {
  if (typeof window === "undefined") return false;
  if (window.matchMedia?.("(prefers-reduced-motion: reduce)").matches) return true;
  try { const c = document.createElement("canvas"); return !(c.getContext("webgl2") || c.getContext("webgl")); } catch { return true; }
})();
export const useStillGlobe = () => STILL;

// reduced motion / no WebGL: pre-rendered beaded globe + a clickable country list
export const StillGlobe = ({ stats, features, onPick, names }) => {
  const dark = useTheme() === "dark";
  const rows = (stats || []).filter((s) => s.pets).sort((a, b) => b.pets - a.pets);
  const byCc = Object.fromEntries(features.map((f) => [ccOf(f), f]));
  return (
    <div data-testid="world-globe-still" className="h-full flex flex-col md:flex-row items-center gap-4 p-3">
      <img src={`/world/globe_still_${dark ? "dark" : "light"}.webp`} alt="beaded world globe" className="globe-still" />
      <ul data-testid="world-still-list" className="flex-1 w-full max-h-full overflow-y-auto hide-scroll grid grid-cols-2 gap-2 content-start">
        {rows.map((s) => byCc[s.cc] && (
          <li key={s.cc}><button data-testid={`world-still-${s.cc}`} onClick={() => onPick(byCc[s.cc])} className="w-full min-h-[44px] text-left px-3 py-2 rounded-2xl bg-[var(--surface)] text-[16px] font-extrabold hover:bg-[var(--surface-2)]">
            {names?.[s.cc] || byCc[s.cc].properties.NAME}<span className="block text-[11.5px] font-bold text-[var(--text-muted)]">{s.pets} pets</span></button></li>
        ))}
      </ul>
    </div>
  );
};
