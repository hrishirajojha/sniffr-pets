// sprites, paw stamps and canvas drawing helpers for the playground hero
const P = (n) => `/play/${n}.webp`;
const NAMES = ["cat_body", "cat_head", "cat_tail", "cat_sit", "cat_lick", "cat_curl", "dog_body", "dog_head", "dog_tail", "dog_c", "dog_star", "dog_sleep", "dog_sit", "dog_bow"];

export const loadSprites = () => {
  const s = {};
  return Promise.all(NAMES.map((n) => new Promise((res) => { const im = new Image(); im.onload = () => { s[n] = im; res(); }; im.onerror = res; im.src = P(n); }))).then(() => s);
};

const blurCanvas = (w, h, fn) => { const c = document.createElement("canvas"); c.width = w; c.height = h; const x = c.getContext("2d"); fn(x); return c; };

const dogPaw = (x) => {
  x.beginPath(); x.ellipse(0, 7, 9, 7.5, 0, 0, 6.28); x.fill();
  [[-10, -4, 3.6], [-4, -10, 3.8], [4, -10, 3.8], [10, -4, 3.6]].forEach(([a, b, r]) => { x.beginPath(); x.ellipse(a, b, r, r * 1.25, a * 0.04, 0, 6.28); x.fill(); });
  [[-11, -10], [-4.5, -16.5], [4.5, -16.5], [11, -10]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 1.1, 0, 6.28); x.fill(); });
};
const catPaw = (x) => {
  x.beginPath(); x.ellipse(0, 5, 6.5, 5.5, 0, 0, 6.28); x.fill();
  [[-7, -3], [-2.5, -7.5], [2.5, -7.5], [7, -3]].forEach(([a, b]) => { x.beginPath(); x.arc(a, b, 2.6, 0, 6.28); x.fill(); });
};
const stamp = (shape, col) => blurCanvas(48, 48, (x) => { x.filter = "blur(1.3px)"; x.fillStyle = col; x.translate(24, 26); shape(x); });
export const makeStamps = () => ({
  day: { dog: stamp(dogPaw, "rgba(10,30,4,1)"), cat: stamp(catPaw, "rgba(10,30,4,1)") },
  night: { dog: stamp(dogPaw, "rgba(200,225,255,1)"), cat: stamp(catPaw, "rgba(200,225,255,1)") },
});
export const shadowSprite = () => blurCanvas(128, 128, (x) => { const g = x.createRadialGradient(64, 64, 4, 64, 64, 62); g.addColorStop(0, "rgba(0,0,0,.42)"); g.addColorStop(1, "rgba(0,0,0,0)"); x.fillStyle = g; x.fillRect(0, 0, 128, 128); });

export const drawPrints = (ctx, prints, now, st, night) => {
  const set = night ? st.night : st.day, base = night ? 0.42 : 0.7;
  for (const p of prints) {
    const age = (now - p.t) / 1000, fade = Math.max(0, 1 - age / 6) * (p.clear ? Math.max(0, 1 - (now - p.clear) / 300) : 1);
    if (fade <= 0) continue;
    const press = Math.min(1, 0.8 + (age / 0.12) * 0.2), sz = p.s * press;
    ctx.save(); ctx.globalAlpha = base * fade; ctx.translate(p.x, p.y); ctx.rotate(p.a + Math.PI / 2);
    ctx.drawImage(set[p.k], -sz / 2, -sz / 2, sz, sz); ctx.restore();
  }
};

export const drawShadow = (ctx, sh, x, y, w, h, a = 0, k = 1) => {
  ctx.save(); ctx.translate(x + 4, y + 7); ctx.rotate(a); ctx.globalAlpha = k; ctx.drawImage(sh, -w * 0.7, -h * 0.62, w * 1.4, h * 1.24); ctx.restore();
};

export const drawHeart = (ctx, x, y, s, a) => {
  ctx.save(); ctx.globalAlpha = a; ctx.translate(x, y); ctx.scale(s, s); ctx.fillStyle = "#E07A5F"; ctx.shadowColor = "rgba(0,0,0,.25)"; ctx.shadowBlur = 6;
  ctx.beginPath(); ctx.moveTo(0, 6); ctx.bezierCurveTo(-14, -4, -8, -16, 0, -8); ctx.bezierCurveTo(8, -16, 14, -4, 0, 6); ctx.fill();
  ctx.font = "800 11px Geist, Inter, sans-serif"; ctx.fillStyle = "#fff"; ctx.textAlign = "center"; ctx.shadowBlur = 4; ctx.fillText("BOOP!", 0, -20); ctx.restore();
};

// a little paw/leg peeking from under the body
export const drawLeg = (ctx, x, y, r, col) => { ctx.fillStyle = col; ctx.beginPath(); ctx.ellipse(x, y, r, r * 1.25, 0, 0, 6.28); ctx.fill(); };

export const drawStars = (ctx, x, y, t) => {
  ctx.save(); ctx.fillStyle = "#FFE680"; ctx.strokeStyle = "rgba(90,60,0,.5)"; ctx.lineWidth = 1;
  for (let i = 0; i < 3; i++) {
    const a = t * 5 + (i * 6.28) / 3, sx = x + Math.cos(a) * 26, sy = y + Math.sin(a) * 12;
    ctx.beginPath(); for (let k = 0; k < 10; k++) { const r = k % 2 ? 2.6 : 6, b = (k * Math.PI) / 5 - Math.PI / 2; ctx.lineTo(sx + Math.cos(b) * r, sy + Math.sin(b) * r); } ctx.closePath(); ctx.fill(); ctx.stroke();
  }
  ctx.restore();
};

export const drawWhoosh = (ctx, x, y, r, a, dir) => {
  ctx.save(); ctx.strokeStyle = "rgba(255,255,255,.4)"; ctx.lineWidth = 2; ctx.lineCap = "round";
  for (let i = 0; i < 4; i++) { const rr = r + i * 7, s = a - dir * (0.5 + i * 0.25); ctx.beginPath(); ctx.arc(x, y, rr, Math.min(s, s - dir * 0.9), Math.max(s, s - dir * 0.9)); ctx.stroke(); }
  ctx.restore();
};

export const drawFlies = (ctx, flies, t, W, H) => {
  ctx.save(); ctx.fillStyle = "#FFE680"; ctx.shadowColor = "#FFE27A"; ctx.shadowBlur = 10;
  for (const f of flies) {
    const x = ((f.x + t * f.vx) % (W + 40) + W + 40) % (W + 40) - 20, y = f.y * H + Math.sin(t * 0.6 + f.p) * 18;
    ctx.globalAlpha = Math.max(0, Math.sin(t * f.b + f.p)) * 0.9; ctx.beginPath(); ctx.arc(x, y, 2.2, 0, 6.28); ctx.fill();
  }
  ctx.restore();
};
