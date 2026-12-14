// photo crop: { focalX, focalY, zoom, rotation } relative to the (rotated) image
export const AX = 0.5;
export const AY = 0.42;
export const DEFAULT_CROP = { focalX: 0.5, focalY: 0.35, zoom: 1, rotation: 0 };
export const normCrop = (c) => ({ ...DEFAULT_CROP, ...(c || {}) });
// small round/square thumbs: keep the saved focal point and zoom
export const cropCss = (crop) => { const c = normCrop(crop); const o = `${(c.focalX * 100).toFixed(1)}% ${(c.focalY * 100).toFixed(1)}%`; return c.rotation % 360 ? { objectFit: "cover", transform: `rotate(${c.rotation}deg) scale(${c.zoom})` } : { objectFit: "cover", objectPosition: o, transformOrigin: o, transform: `scale(${c.zoom})` }; };
const cl = (v, a, b) => Math.min(b, Math.max(a, v));
const r4 = (v) => Math.round(v * 10000) / 10000;

export const layout = (c, ar, W, H) => {
  const e = c.rotation % 180 ? 1 / ar : ar;
  const bw = Math.max(W, H * e);
  const dw = bw * c.zoom, dh = (bw / e) * c.zoom;
  return { dw, dh, tx: cl(W * AX - c.focalX * dw, W - dw, 0), ty: cl(H * AY - c.focalY * dh, H - dh, 0) };
};
export const fromPos = (c, ar, W, H, tx, ty, zoom = c.zoom) => {
  const n = { ...c, zoom: r4(cl(zoom, 1, 3)) };
  const { dw, dh } = layout(n, ar, W, H);
  return { ...n, focalX: r4(cl((W * AX - cl(tx, W - dw, 0)) / dw, 0, 1)), focalY: r4(cl((H * AY - cl(ty, H - dh, 0)) / dh, 0, 1)) };
};
export const zoomAt = (c, ar, W, H, zoom) => {
  const z = cl(zoom, 1, 3);
  const a = layout(c, ar, W, H);
  const u = (W / 2 - a.tx) / a.dw, v = (H / 2 - a.ty) / a.dh;
  const b = layout({ ...c, zoom: z }, ar, W, H);
  return fromPos(c, ar, W, H, W / 2 - u * b.dw, H / 2 - v * b.dh, z);
};
export const rotateCrop = (c) => ({ ...c, rotation: (c.rotation + 90) % 360, focalX: r4(1 - c.focalY), focalY: c.focalX });

export const loadImage = (src) => new Promise((res, rej) => { const i = new Image(); i.crossOrigin = "anonymous"; i.onload = () => res(i); i.onerror = rej; i.src = src; });

let modelP;
export const loadModel = () => {
  if (!modelP) modelP = Promise.all([import("@tensorflow/tfjs"), import("@tensorflow-models/coco-ssd")]).then(([, m]) => m.load()).catch((e) => { modelP = null; throw e; });
  return modelP;
};
const PETS = ["dog", "cat", "bird", "sheep", "horse", "teddy bear"];
const REF = 0.92; // inner shape width / height

const best = (ds) => ds.filter((d) => PETS.includes(d.class)).sort((a, b) => b.score - a.score)[0];
// small pets in wide photos: look again in three square tiles along the long side
const tiles = async (model, img, iw, ih) => {
  const s = Math.min(iw, ih), wide = iw >= ih, span = (wide ? iw : ih) - s;
  let hit = null;
  for (const t of [0, 0.5, 1]) {
    const ox = wide ? span * t : 0, oy = wide ? 0 : span * t;
    const cv = document.createElement("canvas"); cv.width = s; cv.height = s;
    cv.getContext("2d").drawImage(img, ox, oy, s, s, 0, 0, s, s);
    const d = best(await model.detect(cv, 20, 0.15));
    if (d && (!hit || d.score > hit.score)) hit = { ...d, bbox: [d.bbox[0] + ox, d.bbox[1] + oy, d.bbox[2], d.bbox[3]] };
  }
  return hit;
};

export const autoCrop = async (src) => {
  try {
    const [img, model] = await Promise.all([loadImage(src), loadModel()]);
    const iw = img.naturalWidth, ih = img.naturalHeight, ar = iw / ih;
    const det = best(await model.detect(img, 20, 0.15)) || (Math.max(ar, 1 / ar) > 1.25 ? await tiles(model, img, iw, ih) : null);
    if (!det) return { ...DEFAULT_CROP };
    const [x, y, w, h] = det.bbox;
    const bw = Math.max(REF, ar), bh = bw / ar;
    const fill = Math.max(((w / iw) * bw) / REF, (h / ih) * bh);
    return { focalX: r4(cl((x + w / 2) / iw, 0, 1)), focalY: r4(cl((y + h * 0.3) / ih, 0, 1)), zoom: r4(cl(0.85 / fill, 1, 3)), rotation: 0 };
  } catch { return { ...DEFAULT_CROP }; }
};
