import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/examples/jsm/postprocessing/OutputPass.js";

// rhinestone globe: one InstancedMesh of faceted beads, coloured from a country-ID texture
const OCEAN = ["#3EC6D8", "#6FE0E8", "#8FE6EA"];
const JEWELS = ["#FF8FC7", "#C9A7FF", "#FFE45C", "#9BE15D", "#FFA94D", "#FF6B6B", "#7CC8FF", "#7FE8C0", "#E8B4A0", "#FFD166"];
const IW = 1024, IH = 512;
const THEME = { light: { inner: 0.0, spark: 0.9, light: 1.3, env: 0.55 }, dark: { inner: 0.16, spark: 1.6, light: 0.7, env: 0.35 } };

const idCanvas = (features, ccOf) => {
  const cv = document.createElement("canvas");
  cv.width = IW; cv.height = IH;
  const ctx = cv.getContext("2d", { willReadFrequently: true });
  const P = ([lng, lat]) => [((lng + 180) / 360) * IW, ((90 - lat) / 180) * IH];
  features.forEach((f, i) => {
    const id = i + 1;
    ctx.fillStyle = `rgb(${id & 255},${id >> 8},7)`;
    const polys = f.geometry.type === "Polygon" ? [f.geometry.coordinates] : f.geometry.coordinates;
    ctx.beginPath();
    polys.forEach((poly) => poly.forEach((ring) => ring.forEach((pt, k) => { const [x, y] = P(pt); if (k) ctx.lineTo(x, y); else ctx.moveTo(x, y); })));
    ctx.fill("evenodd");
  });
  return ctx.getImageData(0, 0, IW, IH).data;
};
// -1 ocean, -2 seam (anti-aliased border pixel), else feature index
const idAt = (px, n, x, y) => {
  const o = ((((y % IH) + IH) % IH) * IW + ((x % IW) + IW) % IW) * 4;
  if (px[o + 3] < 128) return -1;
  const id = px[o] + (px[o + 1] << 8) - 1;
  return px[o + 2] === 7 && px[o + 3] === 255 && id >= 0 && id < n ? id : -2;
};

const colourCountries = (px, n) => {
  const adj = Array.from({ length: n }, () => new Set());
  for (let y = 0; y < IH; y += 1) for (let x = 0; x < IW; x += 1) {
    const a = idAt(px, n, x, y);
    if (a < 0) continue;
    [[4, 0], [0, 4]].forEach(([dx, dy]) => { const b = idAt(px, n, x + dx, y + dy); if (b >= 0 && b !== a) { adj[a].add(b); adj[b].add(a); } });
  }
  const col = new Array(n).fill(-1);
  [...adj.keys()].sort((a, b) => adj[b].size - adj[a].size).forEach((i) => {
    const used = new Set([...adj[i]].map((j) => col[j]));
    const free = JEWELS.map((_, k) => k).filter((k) => !used.has(k));
    col[i] = free.length ? free[(i * 7) % free.length] : i % JEWELS.length;
  });
  return col;
};

const patch = (mat, U) => {
  mat.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, U);
    sh.vertexShader = "attribute float aCid; attribute float aPhase; uniform float uHover; uniform float uSel; uniform float uTime; varying float vHov; varying float vSel; varying float vTw; varying float vWave; varying float vDim;\n" +
      sh.vertexShader.replace("#include <project_vertex>", `
        vec4 mvPosition = vec4(transformed, 1.0);
        mvPosition = instanceMatrix * mvPosition;
        vec3 bdir = normalize(instanceMatrix[3].xyz);
        vHov = (uHover >= 0.0 && abs(aCid - uHover) < 0.5) ? 1.0 : 0.0;
        vSel = (uSel >= 0.0 && abs(aCid - uSel) < 0.5) ? 1.0 : 0.0;
        vDim = uHover >= 0.0 ? 1.0 - vHov : 0.0;
        vTw = pow(max(0.0, sin(uTime * (1.2 + fract(aPhase * 7.0) * 2.2) + aPhase * 6.2831)), 30.0);
        vWave = vSel * (0.5 + 0.5 * sin(dot(bdir, vec3(0.6, 0.7, 0.3)) * 16.0 - uTime * 2.2));
        mvPosition.xyz += bdir * (vHov * 1.8 + vSel * 0.6);
        mvPosition = modelViewMatrix * mvPosition;
        gl_Position = projectionMatrix * mvPosition;`);
    sh.fragmentShader = "uniform float uInner; uniform float uSpark; varying float vHov; varying float vSel; varying float vTw; varying float vWave; varying float vDim;\n" +
      sh.fragmentShader.replace("#include <color_fragment>", "#include <color_fragment>\n diffuseColor.rgb *= 1.0 - vDim * 0.25;")
        .replace("#include <emissivemap_fragment>", `#include <emissivemap_fragment>
        totalEmissiveRadiance += diffuseColor.rgb * (uInner + vHov * 0.55);
        totalEmissiveRadiance += vec3(1.0, 0.97, 0.9) * vTw * uSpark;
        totalEmissiveRadiance += mix(vec3(1.0, 0.54, 0.45), vec3(1.0, 0.84, 0.42), vWave) * vWave * vSel * 0.9;`);
  };
};

const GLOW_V = `attribute float aPhase; attribute vec3 aCol; uniform float uTime, uScale, uSize; varying float vA; varying vec3 vC;
void main(){ vec4 mv = modelViewMatrix * vec4(position,1.0); float tw = sin(uTime*(0.6+aPhase*0.9)+aPhase*31.4);
 vA = 0.18 + 0.82*pow(max(tw,0.0),4.0); vC = aCol; gl_PointSize = uSize*uScale*(0.75+0.5*vA)/-mv.z; gl_Position = projectionMatrix*mv; }`;
const GLOW_F = `uniform float uStr; varying float vA; varying vec3 vC;
void main(){ float d = length(gl_PointCoord-0.5)*2.0; float a = pow(max(1.0-d,0.0),2.2)*vA*uStr; if(a<0.01) discard; gl_FragColor = vec4(mix(vC,vec3(1.0),0.35)*a, a); }`;
// cheap alpha-safe halo sprites over a subset of land beads (no post-processing)
const addGlow = (scene, camera, renderer, pts, size) => {
  const n = pts.length / 6, pos = new Float32Array(n * 3), colA = new Float32Array(n * 3), ph = new Float32Array(n);
  for (let i = 0; i < n; i++) { pos.set(pts.slice(i * 6, i * 6 + 3), i * 3); colA.set(pts.slice(i * 6 + 3, i * 6 + 6), i * 3); ph[i] = Math.random(); }
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.BufferAttribute(pos, 3)); geo.setAttribute("aCol", new THREE.BufferAttribute(colA, 3)); geo.setAttribute("aPhase", new THREE.BufferAttribute(ph, 1));
  const still = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
  const U = { uTime: { value: 0 }, uScale: { value: 1 }, uSize: { value: size }, uStr: { value: 0.6 } };
  const mat = new THREE.ShaderMaterial({ uniforms: U, vertexShader: GLOW_V, fragmentShader: GLOW_F, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, premultipliedAlpha: true });
  const pts3 = new THREE.Points(geo, mat);
  pts3.frustumCulled = false; pts3.renderOrder = 5;
  const sz = new THREE.Vector2();
  pts3.onBeforeRender = () => { if (!still) U.uTime.value = performance.now() / 1000; renderer.getDrawingBufferSize(sz); U.uScale.value = sz.y / 2 / Math.tan(((camera.fov || 50) * Math.PI) / 360); };
  scene.add(pts3);
  return { U, dispose() { scene.remove(pts3); geo.dispose(); mat.dispose(); } };
};

export const addBeads = (g, features, ccOf, { count, bloom, dark, glow = 0 }) => {
  const scene = g.scene(), renderer = g.renderer(), camera = g.camera(), R = g.getGlobeRadius();
  const n = features.length, px = idCanvas(features, ccOf), col = colourCountries(px, n);
  const U = { uHover: { value: -1 }, uSel: { value: -1 }, uTime: { value: 0 }, uInner: { value: 0 }, uSpark: { value: 1 } };
  const geom = new THREE.IcosahedronGeometry(1, 0);
  const mat = new THREE.MeshStandardMaterial({ roughness: 0.14, metalness: 0.18, flatShading: true });
  patch(mat, U);
  const mesh = new THREE.InstancedMesh(geom, mat, count);
  const cid = new Float32Array(count), phase = new Float32Array(count);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), v = new THREE.Vector3(), s = new THREE.Vector3(), c = new THREE.Color(), e = new THREE.Euler();
  const gp = [], gRate = glow / count;
  const ga = Math.PI * (3 - Math.sqrt(5)), r0 = Math.sqrt((4 * Math.PI) / count) * R * 0.5;
  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count, rr = Math.sqrt(1 - y * y), th = i * ga;
    const x = Math.cos(th) * rr, z = Math.sin(th) * rr;
    const lat = 90 - (Math.acos(y) * 180) / Math.PI, lng = ((((90 - (Math.atan2(z, x) * 180) / Math.PI) + 540) % 360) - 180);
    const id = idAt(px, n, Math.floor(((lng + 180) / 360) * IW), Math.floor(((90 - lat) / 180) * IH));
    const rnd = Math.random(), size = r0 * (0.86 + Math.random() * 0.26);
    v.set(x, y, z).multiplyScalar(R * 1.001 + size * 0.35);
    q.setFromEuler(e.set(rnd * 6.28, Math.random() * 6.28, Math.random() * 6.28));
    s.setScalar(id === -2 ? size * 0.7 : size);
    mesh.setMatrixAt(i, m4.compose(v, q, s));
    c.set(id >= 0 ? JEWELS[col[id]] : id === -1 ? OCEAN[(rnd * 3) | 0] : "#3A2F4A");
    c.offsetHSL(0, 0, (Math.random() - 0.5) * 0.1);
    mesh.setColorAt(i, c);
    cid[i] = id; phase[i] = Math.random();
    if (id >= 0 && Math.random() < gRate * 1.6) { const k = (R * 1.012 + size) / v.length(); gp.push(v.x * k, v.y * k, v.z * k, c.r, c.g, c.b); }
  }
  geom.setAttribute("aCid", new THREE.InstancedBufferAttribute(cid, 1));
  geom.setAttribute("aPhase", new THREE.InstancedBufferAttribute(phase, 1));
  mesh.onBeforeRender = () => { U.uTime.value = performance.now() / 1000; };
  mesh.frustumCulled = false;
  scene.add(mesh);

  const pmrem = new THREE.PMREMGenerator(renderer), env = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
  const prevEnv = scene.environment;
  scene.environment = env;
  const sun = new THREE.DirectionalLight(0xfff4e0, 2.4);
  sun.position.set(-1.2, 1.4, 0.8);
  if (!camera.parent) scene.add(camera);
  camera.add(sun);

  const halo = gp.length ? addGlow(scene, camera, renderer, gp, r0 * 7) : null;
  let passes = [];
  if (bloom) {
    try {
      const comp = g.postProcessingComposer(), sz = renderer.getSize(new THREE.Vector2());
      passes = [new UnrealBloomPass(new THREE.Vector2(sz.x / 2, sz.y / 2), 0.55, 0.35, 0.82), new OutputPass()];
      passes.forEach((p) => comp.addPass(p));
    } catch { passes = []; }
  }
  const idx = Object.fromEntries(features.map((f, i) => [ccOf(f), i]));
  const api = {
    mesh,
    setTheme(d) { const t = THEME[d ? "dark" : "light"]; U.uInner.value = t.inner; U.uSpark.value = t.spark; sun.intensity = t.light; mat.envMapIntensity = t.env; if (passes[0]) passes[0].strength = d ? 0.85 : 0.45; if (halo) halo.U.uStr.value = d ? 0.95 : 0.55; },
    glowCount: gp.length / 6,
    setHover(cc) { U.uHover.value = cc != null && idx[cc] != null ? idx[cc] : -1; },
    setSel(cc) { U.uSel.value = cc != null && idx[cc] != null ? idx[cc] : -1; },
    dispose() {
      halo?.dispose(); scene.remove(mesh); camera.remove(sun); geom.dispose(); mat.dispose(); env.dispose(); pmrem.dispose();
      scene.environment = prevEnv;
      try { const comp = g.postProcessingComposer(); passes.forEach((p) => { comp.removePass(p); p.dispose?.(); }); } catch { /* gone */ }
    },
  };
  api.setTheme(dark);
  return api;
};

export const softwareGL = (renderer) => {
  try { const gl = renderer.getContext(), ext = gl.getExtension("WEBGL_debug_renderer_info"); return /swiftshader|llvmpipe|software/i.test(gl.getParameter(ext ? ext.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); } catch { return false; }
};
export const hidePolys = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false, transparent: true, opacity: 0 });
export const BEAD_OCEAN = { light: ["#33B9CA", "#2398AA"], dark: ["#1A5866", "#0F3A47"] };
