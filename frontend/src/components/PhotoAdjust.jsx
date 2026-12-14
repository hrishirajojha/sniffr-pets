import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { toast } from "@/lib/toast";
import { PetFrame } from "./PetFrame";
import { http, deviceId, imgSrc, errMsg } from "../lib/api";
import { normCrop, layout, fromPos, zoomAt, rotateCrop, loadImage, autoCrop, DEFAULT_CROP } from "../lib/crop";

export const Finding = () => (
  <div data-testid="finding-angle" className="flex flex-col items-center gap-3 py-16">
    <img src="/art/prop-ball.png" alt="" className="w-14 h-14 object-contain" />
    <p className="t-body">finding the cutest angle…</p>
  </div>
);

export const PhotoAdjust = ({ src, crop, auto, onChange, w }) => {
  const box = useRef(null);
  const cur = useRef(normCrop(crop));
  const pts = useRef(new Map());
  const pinch = useRef(null);
  const [ar, setAr] = useState(null);
  const [drag, setDrag] = useState(false);
  cur.current = normCrop(crop);
  const c = cur.current;

  useEffect(() => { loadImage(src).then((i) => setAr(i.naturalWidth / i.naturalHeight)).catch(() => {}); }, [src]);
  const dims = () => { const r = box.current.querySelector(".pf-photo").getBoundingClientRect(); return [r.width, r.height]; };
  const apply = (n) => { cur.current = n; onChange(n); };
  const zoomTo = (z) => { if (!ar) return; const [W, H] = dims(); apply(zoomAt(cur.current, ar, W, H, z)); };

  useEffect(() => {
    const el = box.current;
    const wheel = (e) => { e.preventDefault(); zoomTo(cur.current.zoom * Math.exp(-e.deltaY * (e.ctrlKey ? 0.01 : 0.002))); };
    el.addEventListener("wheel", wheel, { passive: false });
    return () => el.removeEventListener("wheel", wheel);
  });

  const dist = () => { const [a, b] = [...pts.current.values()]; return Math.hypot(a.x - b.x, a.y - b.y); };
  const down = (e) => {
    e.currentTarget.setPointerCapture(e.pointerId);
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2) pinch.current = { d: dist(), z: cur.current.zoom };
    setDrag(true);
  };
  const move = (e) => {
    const p = pts.current.get(e.pointerId);
    if (!p || !ar) return;
    pts.current.set(e.pointerId, { x: e.clientX, y: e.clientY });
    if (pts.current.size === 2 && pinch.current) { zoomTo(pinch.current.z * (dist() / pinch.current.d)); return; }
    const [W, H] = dims();
    const a = layout(cur.current, ar, W, H);
    apply(fromPos(cur.current, ar, W, H, a.tx + e.clientX - p.x, a.ty + e.clientY - p.y));
  };
  const up = (e) => {
    pts.current.delete(e.pointerId);
    if (pts.current.size < 2) pinch.current = null;
    if (pts.current.size === 0) setDrag(false);
  };

  return (
    <div data-testid="photo-adjust" className="flex flex-col items-center w-full">
      <div ref={box} data-testid="adjust-drag-area" onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
        className="max-w-full select-none" style={{ touchAction: "none", cursor: drag ? "grabbing" : "grab" }}>
        <PetFrame photo={src} crop={c} theme={1} size="xl" testId="adjust-preview-frame" style={w ? { "--pf-w": w } : undefined}
          overlay={drag ? <span data-testid="face-guide" className="pf-guide"><i>face here</i></span> : null} />
      </div>
      <label className={`${w ? "mt-3" : "mt-6"} w-full max-w-[340px] flex items-center gap-3`}>
        <span className="text-[16px] font-medium text-[var(--ink-2)]">zoom</span>
        <input data-testid="zoom-slider" type="range" min="1" max="3" step="0.01" value={c.zoom} onChange={(e) => zoomTo(Number(e.target.value))} className="zoom-slider flex-1" aria-label="zoom" style={{ "--thumb": `url(${window.location.origin}/art/prop-treat.png)` }} />
        <span data-testid="zoom-value" className="text-[16px] text-[var(--ink-2)] w-10 text-right">{c.zoom.toFixed(1)}×</span>
      </label>
      <div className={`${w ? "mt-2" : "mt-4"} flex gap-3`}>
        <button type="button" data-testid="adjust-rotate-btn" className="btn" onClick={() => apply(rotateCrop(cur.current))}>rotate</button>
        <button type="button" data-testid="adjust-reset-btn" className="btn" onClick={() => apply({ ...(auto || DEFAULT_CROP) })}>reset</button>
      </div>
    </div>
  );
};

// full-screen adjust screen for an existing pet
export const AdjustOverlay = ({ pet, onClose, onSaved }) => {
  const src = imgSrc(pet.photo_url);
  const [auto, setAuto] = useState(null);
  const [crop, setCrop] = useState(pet.crop || null);
  const [busy, setBusy] = useState(false);
  useEffect(() => { let on = true; autoCrop(src).then((a) => { if (on) { setAuto(a); setCrop((c) => c || a); } }); return () => { on = false; }; }, [src]);
  const save = async () => {
    setBusy(true);
    try { const { data } = await http.post(`/pets/${pet.id}/settings`, { device_id: deviceId(), crop }); onSaved(data); onClose(); }
    catch (e) { toast(errMsg(e, "Couldn't save that. Try again.")); }
    setBusy(false);
  };
  return createPortal(
    <div data-testid="adjust-overlay" role="dialog" aria-label="adjust photo" className="fade-in fixed inset-0 z-[150] overflow-y-auto bg-[var(--paper)]" style={{ backgroundImage: "var(--grain)" }}>
      <div className="mx-auto w-full max-w-[560px] px-4 py-8 flex flex-col items-center">
        <p className="kicker">Adjust photo</p>
        <h2 className="t-h2 text-center mt-2">Get the <em>good</em> side</h2>
        <div className="mt-6 w-full">{auto && crop ? <PhotoAdjust src={src} crop={crop} auto={auto} onChange={setCrop} /> : <Finding />}</div>
        <div className="mt-8 flex gap-3 btn-level">
          <button type="button" data-testid="adjust-save-btn" disabled={busy || !crop} className="btn btn-red" onClick={save}>{busy ? "fetching…" : "save"}</button>
          <button type="button" data-testid="adjust-cancel-btn" className="btn" onClick={onClose}>cancel</button>
        </div>
      </div>
    </div>, document.body);
};
