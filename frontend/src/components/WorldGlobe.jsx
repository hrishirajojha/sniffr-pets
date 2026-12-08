import { useEffect, useMemo, useRef, useState } from "react";
import Globe from "react-globe.gl";
import * as THREE from "three";
import { useTheme } from "../lib/theme";
import { imgSrc } from "../lib/api";

const FIX = { France: "FR", Norway: "NO", Kosovo: "XK" };
export const ccOf = (f) => (f.properties.ISO_A2 !== "-99" ? f.properties.ISO_A2 : FIX[f.properties.ADMIN] || f.properties.ISO_A3);
const PAW = '<svg viewBox="0 0 40 40" width="13" height="13" fill="#FF8A73" style="display:inline;vertical-align:-2px"><ellipse cx="20" cy="26" rx="8" ry="6.5"/><circle cx="10" cy="16" r="3.4"/><circle cx="16.5" cy="10" r="3.4"/><circle cx="23.5" cy="10" r="3.4"/><circle cx="30" cy="16" r="3.4"/></svg>';

const centroid = (f) => {
  const pts = (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates).sort((a, b) => b[0].length - a[0].length)[0][0];
  const lng = pts.reduce((s, p) => s + p[0], 0) / pts.length, lat = pts.reduce((s, p) => s + p[1], 0) / pts.length;
  return { lat, lng };
};

// nudge pins of neighbouring countries (e.g. europe) apart so each stays tappable
const spread = (pins, min = 13) => {
  for (let it = 0; it < 30; it++) {
    for (let i = 0; i < pins.length; i++) for (let j = i + 1; j < pins.length; j++) {
      const a = pins[i], b = pins[j];
      const dx = (b.lng - a.lng) * Math.cos(((a.lat + b.lat) / 2) * Math.PI / 180), dy = b.lat - a.lat;
      const d = Math.hypot(dx, dy) || 0.01;
      if (d < min) { const k = (min - d) / 2 / d; a.lat -= dy * k; b.lat += dy * k; a.lng -= dx * k; b.lng += dx * k; }
    }
  }
  return pins;
};

export const WorldGlobe = ({ stats, onPick, selected, globeRef, width, height }) => {
  const dark = useTheme() === "dark";
  const [geo, setGeo] = useState([]);
  const [hover, setHover] = useState(null);
  const [kbd, setKbd] = useState(null);
  const box = useRef(null);
  useEffect(() => { fetch("/data/countries-110m.geojson").then((r) => r.json()).then((d) => setGeo(d.features.filter((f) => f.properties.ISO_A3 !== "ATA"))); }, []);
  const byCc = useMemo(() => Object.fromEntries((stats || []).map((s) => [s.cc, s])), [stats]);
  const pins = useMemo(() => spread(geo.filter((f) => byCc[ccOf(f)]?.pin).map((f) => ({ ...centroid(f), f, s: byCc[ccOf(f)] }))), [geo, byCc]);
  const material = useMemo(() => new THREE.MeshPhongMaterial({ color: dark ? "#16223F" : "#CFE8FF", shininess: 6 }), [dark]);
  const g = () => globeRef.current;

  useEffect(() => {
    if (!g() || !geo.length) return undefined;
    const c = g().controls();
    c.autoRotate = true; c.autoRotateSpeed = 0.35; c.enableDamping = true;
    const stop = () => { c.autoRotate = false; };
    const el = box.current;
    el.addEventListener("pointerdown", stop); el.addEventListener("wheel", stop, { passive: true });
    const vis = () => (document.hidden ? g()?.pauseAnimation() : g()?.resumeAnimation());
    document.addEventListener("visibilitychange", vis);
    return () => { el.removeEventListener("pointerdown", stop); el.removeEventListener("wheel", stop); document.removeEventListener("visibilitychange", vis); };
  }, [geo.length]); // eslint-disable-line react-hooks/exhaustive-deps

  const nearest = (pov) => geo.reduce((best, f) => { const c = centroid(f); const d = (c.lat - pov.lat) ** 2 + (((c.lng - pov.lng + 540) % 360) - 180) ** 2; return !best || d < best.d ? { f, d } : best; }, null)?.f;
  const onKey = (e) => {
    const pov = g().pointOfView();
    const step = { ArrowLeft: [0, -12], ArrowRight: [0, 12], ArrowUp: [10, 0], ArrowDown: [-10, 0] }[e.key];
    if (step) {
      e.preventDefault(); g().controls().autoRotate = false;
      const next = { lat: Math.max(-70, Math.min(70, pov.lat + step[0])), lng: pov.lng + step[1], altitude: pov.altitude };
      g().pointOfView(next, 400); setKbd(nearest(next));
    } else if (e.key === "Enter") {
      const f = kbd || nearest(pov);
      if (f) onPick(f, centroid(f));
    }
  };
  const lit = (f) => f === hover || f === kbd || (selected && ccOf(f) === selected);
  const label = (f) => { const s = byCc[ccOf(f)]; return `<div class="globe-tip">${f.properties.NAME} · ${s?.pets || 0} pets${s?.score ? ` · cutest score ${s.score} ${PAW}` : ""}</div>`; };

  return (
    <div ref={box} data-testid="world-globe" tabIndex={0} role="application" aria-label={`world globe. arrow keys rotate, enter opens ${kbd ? kbd.properties.NAME : "the country in view"}`} onKeyDown={onKey}
      className="relative outline-none rounded-[30px] focus-visible:ring-4 ring-[var(--tomato)]">
      <Globe ref={globeRef} width={width} height={height} backgroundColor="rgba(0,0,0,0)" globeMaterial={material} showAtmosphere atmosphereColor={dark ? "#7FA8FF" : "#FFD3C2"} atmosphereAltitude={0.16}
        rendererConfig={{ preserveDrawingBuffer: true, antialias: true }}
        polygonsData={geo} polygonsTransitionDuration={250}
        polygonAltitude={(f) => (lit(f) ? 0.05 : 0.008)}
        polygonCapColor={(f) => (lit(f) ? "#FF8A73" : byCc[ccOf(f)] ? (dark ? "#3A3150" : "#FFE2C8") : (dark ? "#26213A" : "#FFF3E4"))}
        polygonSideColor={() => (dark ? "rgba(127,168,255,.25)" : "rgba(232,111,88,.25)")}
        polygonStrokeColor={() => (dark ? "#8FB3FF" : "#E9C9B4")}
        polygonLabel={label} onPolygonHover={setHover} onPolygonClick={(f) => onPick(f, centroid(f))}
        htmlElementsData={pins} htmlAltitude={0.06}
        htmlElement={(d) => {
          const wrap = document.createElement("div");
          const el = document.createElement("button");
          el.className = "globe-pin"; el.setAttribute("aria-label", `${d.f.properties.NAME}, ${d.s.pets} pets`); el.dataset.testid = `globe-pin-${d.s.cc}`;
          el.innerHTML = `<img src="${imgSrc(d.s.pin.photo_url)}" alt="" class="${d.s.pin.cutout ? "cut" : ""}"/><span>${d.s.pets}</span>`;
          el.onclick = (ev) => { ev.stopPropagation(); onPick(d.f, d); };
          wrap.style.pointerEvents = "auto";
          wrap.appendChild(el);
          return wrap;
        }} />
    </div>
  );
};
