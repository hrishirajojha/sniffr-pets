// shrink a picked photo in the browser before it is sent: longest side 1600px, WebP 0.82 (JPEG fallback), EXIF-rotated
export const MAX_SIDE = 1600;
const MAX_BYTES = 25 * 1024 * 1024;
const OK = /^image\/(jpeg|png|webp|heic|heif)$/i;
const isHeic = (f) => /hei[cf]/i.test(f.type) || /\.hei[cf]$/i.test(f.name || "");
export class PhotoError extends Error {}
const BAD_TYPE = "this photo type didn't work, try a JPG or screenshot";

const decode = async (blob) => {
  try { return await createImageBitmap(blob, { imageOrientation: "from-image" }); } catch { /* older browsers */ }
  return new Promise((res, rej) => { const i = new Image(); const u = URL.createObjectURL(blob); i.onload = () => { URL.revokeObjectURL(u); res(i); }; i.onerror = () => { URL.revokeObjectURL(u); rej(new Error("decode")); }; i.src = u; });
};
const toBlob = (cv, type) => new Promise((res) => cv.toBlob(res, type, 0.82));

export const checkPhoto = (file) => {
  if (file.size > MAX_BYTES) throw new PhotoError("that photo is a bit too big, try one under 25 MB");
  if (!OK.test(file.type) && !isHeic(file)) throw new PhotoError(BAD_TYPE);
};

// returns { blob, width, height } ready to upload; never the original file
export const shrinkPhoto = async (file) => {
  checkPhoto(file);
  let src = file;
  if (isHeic(file)) {
    try { const heic2any = (await import("heic2any")).default; const out = await heic2any({ blob: file, toType: "image/jpeg", quality: 0.9 }); src = Array.isArray(out) ? out[0] : out; } catch { throw new PhotoError(BAD_TYPE); }
  }
  let img;
  try { img = await decode(src); } catch { throw new PhotoError(BAD_TYPE); }
  const iw = img.width, ih = img.height, k = Math.min(1, MAX_SIDE / Math.max(iw, ih));
  const cv = document.createElement("canvas"); cv.width = Math.round(iw * k); cv.height = Math.round(ih * k);
  const cx = cv.getContext("2d"); cx.imageSmoothingQuality = "high"; cx.drawImage(img, 0, 0, cv.width, cv.height);
  img.close?.();
  let blob = await toBlob(cv, "image/webp");
  if (!blob || blob.type !== "image/webp") blob = await toBlob(cv, "image/jpeg");
  if (!blob) throw new PhotoError(BAD_TYPE);
  return { blob, width: cv.width, height: cv.height };
};
