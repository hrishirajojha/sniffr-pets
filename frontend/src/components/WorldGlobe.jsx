import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Globe from "react-globe.gl";
import * as THREE from "three";
import { useTheme } from "../lib/theme";
import { imgSrc } from "../lib/api";
import { startLoop, setLoop, stopLoop, trackGlobe } from "../lib/loops";

const FIX = { France: "FR", Norway: "NO", Kosovo: "XK" };
export const ccOf = (f) => (f.properties.ISO_A2 !== "-99" ? f.properties.ISO_A2 : FIX[f.properties.ADMIN] || f.properties.ISO_A3);
const PAW = '<svg viewBox="0 0 40 40" width="13" height="13" fill="#FF8A73" style="display:inline;vertical-align:-2px"><ellipse cx="20" cy="26" rx="8" ry="6.5"/><circle cx="10" cy="16" r="3.4"/><circle cx="16.5" cy="10" r="3.4"/><circle cx="23.5" cy="10" r="3.4"/><circle cx="30" cy="16" r="3.4"/></svg>';
const MOBILE = typeof window !== "undefined" && (window.matchMedia?.("(pointer: coarse)").matches || window.innerWidth < 768);

export const centroid = (f) => {
  const pts = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : [...f.geometry.coordinates]).sort((a, b) => b[0].length - a[0].length)[0][0];
  const lng = pts.reduce((s, p) => s + p[0], 0) / pts.length, lat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return { lat, lng };
};

// light ocean: pastel day side #BFDDF5 fading to #A9CFEE on the night side, never grey
const hex = (h) => new THREE.Vector3(parseInt(h.slice(1, 3), 16) / 255, parseInt(h.slice(3, 5), 16) / 255, parseInt(h.slice(5, 7), 16) / 255);
const OCEAN = { light: ["#BFDDF5", "#A9CFEE"], dark: ["#22335C", "#131C38"] };
const ATMO = { light: "#FFD3C2", dark: "#7FA8FF" };
const lightOcean = () => new THREE.ShaderMaterial({
  uniforms: { day: { value: hex(OCEAN.light[0]) }, night: { value: hex(OCEAN.light[1]) } },
  vertexShader: "varying vec3 vN; void main(){ vN = normalize(normalMatrix * normal); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }",
  fragmentShader: "uniform vec3 day; uniform vec3 night; varying vec3 vN; void main(){ float t = smoothstep(-0.2, 0.8, dot(vN, normalize(vec3(-0.45, 0.5, 0.75)))); gl_FragColor = vec4(mix(night, day, t), 1.0); }",
});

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
    const off = () => { down = false; bump(1200); };
    const poke = () => bump(400);
    const wheel = () => bump(800);
    el.addEventListener("pointerdown", on); window.addEventListener("pointerup", off);
    el.addEventListener("pointermove", poke); el.addEventListener("wheel", wheel, { passive: true });
    const loop = (now) => {
      if (down || now < activity.until) { g.resumeAnimation(); return; }
      g.pauseAnimation();
      // slow GPUs: idle frames take at most ~20% of the time, so taps never queue behind renders
      const gap = c.autoRotate ? Math.max(33, cost * 4) : Math.max(500, cost * 4);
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
    el.innerHTML = `${d.group.slice(0, 3).map((p) => `<img src="${imgSrc(p.s.pin.photo_url)}" alt="" class="${p.s.pin.cutout ? "cut" : ""}"/>`).join("")}<b>${total}</b>`;
    el.onclick = (ev) => { ev.stopPropagation(); flyTo(g(), { lat: d.lat, lng: d.lng, altitude: Math.max(0.5, g().pointOfView().altitude * 0.4) }, 800); };
  } else {
    el.className = "globe-pin"; el.setAttribute("aria-label", `${d.f.properties.NAME}, ${d.s.pets} pets`); el.dataset.testid = `globe-pin-${d.s.cc}`;
    el.innerHTML = `<img src="${imgSrc(d.s.pin.photo_url)}" alt="" class="${d.s.pin.cutout ? "cut" : ""}"/><span>${d.s.pets}</span>`;
    el.onclick = (ev) => { ev.stopPropagation(); onPick(d.f); };
  }
  wrap.appendChild(el);
  return wrap;
};

export const WorldGlobe = ({ stats, onPick, selected, globeRef, width, height }) => {
  const dark = useTheme() === "dark";
  const [geo, setGeo] = useState([]);
  const [hover, setHover] = useState(null);
  const [kbd, setKbd] = useState(null);
  const [ready, setReady] = useState(false);
  const box = useRef(null);
  useEffect(() => { fetch("/data/countries-110m.geojson").then((r) => r.json()).then((d) => setGeo(d.features.filter((f) => f.properties.ISO_A3 !== "ATA"))); }, []);
  const byCc = useMemo(() => Object.fromEntries((stats || []).map((s) => [s.cc, s])), [stats]);
  const [alt, setAlt] = useState(2.5);
  const base = useMemo(() => geo.filter((f) => byCc[ccOf(f)]?.pin).map((f) => ({ ...centroid(f), f, s: byCc[ccOf(f)] })), [geo, byCc]);
  const pins = useMemo(() => cluster(base, 4.6 * alt * Math.max(1, 620 / Math.min(width, height))), [base, alt, width, height]);
  // one material + one atmosphere for both themes: a theme switch only swaps colours, nothing is rebuilt or recompiled
  const material = useMemo(lightOcean, []);
  const [atmo0] = useState(() => ATMO[dark ? "dark" : "light"]);
  useEffect(() => {
    const k = dark ? "dark" : "light";
    material.uniforms.day.value.copy(hex(OCEAN[k][0])); material.uniforms.night.value.copy(hex(OCEAN[k][1]));
    g()?.scene().traverse((o) => { if (o.__globeObjType === "atmosphere") o.material.uniforms.color.value.set(ATMO[k]); });
    bump(300);
  }, [dark, ready]); // eslint-disable-line react-hooks/exhaustive-deps
  const g = () => globeRef.current;

  useEffect(() => {
    if (!g() || !geo.length) return undefined;
    const c = g().controls();
    c.autoRotate = true; c.autoRotateSpeed = 0.35; c.enableDamping = true;
    g().renderer().setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
    const stop = () => { c.autoRotate = false; };
    const el = box.current;
    el.addEventListener("pointerdown", stop); el.addEventListener("wheel", stop, { passive: true });
    setReady(true);
    const untrack = trackGlobe(g());
    const inst = g();
    return () => { el.removeEventListener("pointerdown", stop); el.removeEventListener("wheel", stop); untrack(); release(inst, material); };
  }, [geo.length]); // eslint-disable-line react-hooks/exhaustive-deps
  useRenderBudget(globeRef, box, ready);
  useEffect(() => { bump(600); }, [hover, kbd, selected]);
  useEffect(() => { bump(1500); }, [pins]);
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
  const lit = (f) => f === hover || f === kbd || (selected && ccOf(f) === selected);
  const label = (f) => { const s = byCc[ccOf(f)]; return `<div class="globe-tip">${f.properties.NAME} · ${s?.pets || 0} pets${s?.score ? ` · cutest score ${Number(s.score).toFixed(1)} ${PAW}` : ""}</div>`; };

  return (
    <div ref={box} data-testid="world-globe" tabIndex={0} role="application" aria-label={`world globe. arrow keys rotate, enter opens ${kbd ? kbd.properties.NAME : "the country in view"}`} onKeyDown={onKey}
      className="globe-box relative rounded-[30px]" style={{ width, height }}>
      <Globe ref={globeRef} width={width} height={height} backgroundColor="rgba(0,0,0,0)" globeMaterial={material} showAtmosphere atmosphereColor={atmo0} atmosphereAltitude={0.16}
        rendererConfig={{ antialias: !MOBILE, powerPreference: "high-performance" }}
        polygonsData={geo} polygonsTransitionDuration={MOBILE ? 0 : 250} polygonCapCurvatureResolution={MOBILE ? 12 : 5}
        polygonAltitude={(f) => (lit(f) ? 0.05 : 0.008)}
        polygonCapColor={(f) => (lit(f) ? "#FF8A73" : byCc[ccOf(f)] ? (dark ? "#3A3150" : "#FFE2C8") : (dark ? "#26213A" : "#FFF3E4"))}
        polygonSideColor={() => (dark ? "rgba(127,168,255,.25)" : "rgba(232,111,88,.25)")}
        polygonStrokeColor={() => (dark ? "#8FB3FF" : "#E9C9B4")}
        polygonLabel={label} onPolygonHover={setHover} onPolygonClick={(f) => onPick(f)}
        onZoom={(pov) => setAlt(Math.round(pov.altitude * 4) / 4)}
        htmlElementsData={pins} htmlAltitude={0.06} htmlElement={htmlEl} />
    </div>
  );
};

// off-screen globe used only for the share card: centred on the country, country in coral
export const SnapGlobe = ({ features, cc, onSnap }) => {
  const ref = useRef(null);
  const [mounted, setMounted] = useState(false);
  // mount the hidden globe only after the share sheet has painted
  useEffect(() => {
    const t = setTimeout(() => (window.requestIdleCallback ? window.requestIdleCallback(() => setMounted(true), { timeout: 600 }) : setMounted(true)), 120);
    return () => clearTimeout(t);
  }, []);
  const material = useMemo(lightOcean, []);
  useEffect(() => () => material.dispose(), [material]);
  const f = features.find((x) => ccOf(x) === cc);
  useEffect(() => {
    if (!f) { onSnap(null); return undefined; }
    let t, untrack, inst;
    const go = () => {
      const c = centroid(f);
      ref.current?.pointOfView({ ...c, altitude: 1.7 }, 0);
      t = setTimeout(async () => { await document.fonts.ready; try { onSnap(ref.current.renderer().domElement.toDataURL("image/png")); } catch { onSnap(null); } }, 1200);
      untrack = trackGlobe(ref.current);
      inst = ref.current;
    };
    if (!mounted) return undefined;
    const wait = setInterval(() => { if (ref.current) { clearInterval(wait); go(); } }, 50);
    return () => { clearInterval(wait); clearTimeout(t); untrack?.(); if (inst) release(inst); };
  }, [cc, mounted]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <div aria-hidden="true" data-testid="share-globe-offscreen" style={{ position: "fixed", left: -10000, top: 0, width: 480, height: 480, pointerEvents: "none" }}>
      {mounted && <Globe ref={ref} width={480} height={480} backgroundColor="rgba(0,0,0,0)" globeMaterial={material} showAtmosphere atmosphereColor="#FFD3C2" atmosphereAltitude={0.16}
        rendererConfig={{ preserveDrawingBuffer: true, antialias: true }}
        polygonsData={features} polygonsTransitionDuration={0}
        polygonAltitude={(x) => (ccOf(x) === cc ? 0.04 : 0.008)}
        polygonCapColor={(x) => (ccOf(x) === cc ? "#FF8A73" : "#FFF3E4")}
        polygonSideColor={() => "rgba(232,111,88,.25)"} polygonStrokeColor={() => "#E9C9B4"} />}
    </div>
  );
};
