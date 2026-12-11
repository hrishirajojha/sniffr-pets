import * as THREE from "three";

// the globe is painted in code like a children's atlas: pastel countries, a wavy ocean, dashed grid, ice caps and dry-brush grain
const PASTEL = ["#C6D4B4", "#F6E7B8", "#F2CFD6", "#EFD5C8", "#D8D2EC", "#D5E3DA"];
const shade = (hex, k) => { const n = parseInt(hex.slice(1), 16); return `rgb(${[n >> 16, (n >> 8) & 255, n & 255].map((v) => Math.round(v * k)).join(",")})`; };
const polys = (f) => (f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates);
const bbox = (f) => { const a = [180, 90, -180, -90]; polys(f).forEach((p) => p[0].forEach(([x, y]) => { a[0] = Math.min(a[0], x); a[1] = Math.min(a[1], y); a[2] = Math.max(a[2], x); a[3] = Math.max(a[3], y); })); return a; };

export const paintGlobe = (features, top, ccOf) => {
  const W = 2048, H = 1024, cv = document.createElement("canvas");
  cv.width = W; cv.height = H;
  const g = cv.getContext("2d");
  let seed = 11;
  const r = () => (seed = (seed * 16807) % 2147483647) / 2147483647;
  const X = (lon) => ((lon + 180) / 360) * W, Y = (lat) => ((90 - lat) / 180) * H;
  g.fillStyle = "#BFD8E6"; g.fillRect(0, 0, W, H);
  g.strokeStyle = "#A9C8DA"; g.lineWidth = 1; g.lineCap = "round"; g.lineJoin = "round";
  for (let i = 0; i < 1500; i++) { const x = r() * W, y = r() * H, w = 8 + r() * 14; g.beginPath(); g.moveTo(x, y); g.quadraticCurveTo(x + w / 2, y - 3 - r() * 3, x + w, y); g.stroke(); }
  // six pastels, picked so countries whose boxes touch get different ones
  const boxes = features.map(bbox), col = [];
  features.forEach((f, i) => {
    const used = new Set();
    for (let j = 0; j < i; j++) { const a = boxes[i], b = boxes[j]; if (a[0] <= b[2] + 1 && b[0] <= a[2] + 1 && a[1] <= b[3] + 1 && b[1] <= a[3] + 1) used.add(col[j]); }
    let c = i % 6;
    for (let k = 0; k < 6; k++) if (!used.has((i + k) % 6)) { c = (i + k) % 6; break; }
    col.push(c);
  });
  const path = (f, jit) => {
    g.beginPath();
    polys(f).forEach((poly) => poly.forEach((ring) => {
      ring.forEach(([lo, la], k) => { const x = X(lo) + (r() - 0.5) * jit, y = Y(la) + (r() - 0.5) * jit; if (k) g.lineTo(x, y); else g.moveTo(x, y); });
      g.closePath();
    }));
  };
  g.strokeStyle = "#8FA47A"; g.lineWidth = 3.6;
  features.forEach((f) => { path(f, 1.3); g.stroke(); });
  features.forEach((f, i) => { path(f, 0); g.fillStyle = top.includes(ccOf(f)) ? shade(PASTEL[col[i]], 0.88) : PASTEL[col[i]]; g.fill("evenodd"); });
  g.strokeStyle = "#F6F0E4"; g.lineWidth = 1;
  features.forEach((f) => { path(f, 0); g.stroke(); });
  g.setLineDash([6, 9]); g.strokeStyle = "rgba(31,27,22,.15)";
  for (let lon = -150; lon < 180; lon += 30) { g.beginPath(); g.moveTo(X(lon), 0); g.lineTo(X(lon), H); g.stroke(); }
  for (let lat = -60; lat <= 60; lat += 30) { g.beginPath(); g.moveTo(0, Y(lat)); g.lineTo(W, Y(lat)); g.stroke(); }
  g.setLineDash([]);
  g.fillStyle = "rgba(255,255,255,.88)";
  [[0, Y(82), 1], [H, Y(-70), -1]].forEach(([edge, at]) => {
    g.beginPath(); g.moveTo(0, edge);
    for (let x = 0; x <= W; x += 24) g.lineTo(x, at + (r() - 0.5) * 14);
    g.lineTo(W, edge); g.closePath(); g.fill();
  });
  for (let i = 0; i < 70000; i++) { g.fillStyle = r() > 0.5 ? "rgba(255,255,255,.06)" : "rgba(31,27,22,.06)"; g.fillRect(r() * W, r() * H, 1.5, 1.5); }
  g.strokeStyle = "rgba(255,255,255,.08)";
  for (let i = 0; i < 1100; i++) { const x = r() * W, y = r() * H, l = 18 + r() * 46; g.lineWidth = 1.5 + r() * 3; g.beginPath(); g.moveTo(x, y); g.lineTo(x + l, y - l * 0.18 + (r() - 0.5) * 4); g.stroke(); }
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 4;
  return new THREE.MeshBasicMaterial({ map: tex });
};

// camera height at which the whole globe takes `part` of the panel's smaller side
export const fitAltitude = (w, h, part = 0.78) => 1 / Math.sin(Math.atan(part * Math.tan((25 * Math.PI) / 180) * Math.min(1, w / h))) - 1;
