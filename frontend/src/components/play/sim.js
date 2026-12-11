import { loadSprites, makeStamps, shadowSprite, drawPrints, drawShadow, drawHeart, drawLeg, drawStars, drawWhoosh, drawFlies } from "./draw";

const TAU = Math.PI * 2;
const angDiff = (a, b) => { let d = (a - b) % TAU; if (d > Math.PI) d -= TAU; if (d < -Math.PI) d += TAU; return d; };
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const ease = (k) => 1 - (1 - k) ** 3;
const UI = "a,button,input,textarea,select,label,[data-pg-ui]";
const isUI = (t) => !!t?.closest?.(UI);
const typing = (t) => t && (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName) || t.isContentEditable);
export const IDLE_MS = 6000;

// cat = cursor, dog = chaser; one rAF loop drives animals, prints, objects and the sniff lens
export const createPlay = (root, R, cb) => {
  const mobile = window.matchMedia("(pointer: coarse)").matches || window.innerWidth < 768;
  const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
  const sc = mobile ? 0.7 : 1, CL = 60 * sc, DL = 160 * sc;
  const cx = { p: R.prints.getContext("2d"), d: R.dog.getContext("2d"), c: R.cat.getContext("2d") };
  const stamps = makeStamps(), shadow = shadowSprite();
  let sp = null, W = 0, H = 0, raf = 0, seen = true, last = performance.now(), dead = false, rects = [], objs = [], lensD = 0, statT = 0;
  const t0 = performance.now();
  const S = {
    arriving: !reduced, lastInput: t0, mode: "play", lensR: 80, lensK: 0, lensHeld: false, idle: false, idleT0: 0, boopCool: 0,
    ptr: { x: 0, y: 0, known: false, inside: false, over: false, touch: false, lifted: false, down: null },
    prints: [], hearts: [], flies: Array.from({ length: mobile ? 6 : 14 }, () => ({ x: Math.random() * 2000, y: Math.random(), vx: 6 + Math.random() * 10, p: Math.random() * 6, b: 0.8 + Math.random() * 1.2 })),
  };
  const cat = { x: 0, y: 0, vx: 0, vy: 0, sp: 0, a: -Math.PI / 2, st: "run", lastRun: 0, head: 0, gl: 0, nextGl: 0, hop: -1e9, nextHop: 0, tailK: 1, alpha: 1, dist: 0, side: 1, squash: -1e9, ph: 0, idleA: 0 };
  const dog = { x: 0, y: 0, vx: 0, vy: 0, a: -Math.PI / 2, mA: -Math.PI / 2, ph: 0, head: 0, ramp: 1, freeze: 0, pounce: null, shake: 0, bow: 0, nextBow: 0, nearT: 0, dist: 0, side: 1, squash: -1e9, scale: 1, puffs: [], nextPuff: 0, idle: null };

  const size = () => {
    W = root.clientWidth; H = root.clientHeight;
    [R.prints, R.dog, R.cat].forEach((c) => { c.width = W * dpr; c.height = H * dpr; c.style.width = `${W}px`; c.style.height = `${H}px`; c.getContext("2d").setTransform(dpr, 0, 0, dpr, 0, 0); });
    const rr = root.getBoundingClientRect();
    rects = (R.avoid?.() || []).filter(Boolean).map((el) => { const b = el.getBoundingClientRect(); return { l: b.left - rr.left - 24, t: b.top - rr.top - 24, r: b.right - rr.left + 24, b: b.bottom - rr.top + 24 }; }).filter((b) => b.r - b.l > 48);
    objs = (R.objs?.() || []).map((o, i) => ({ ...o, hx: o.el.offsetLeft + o.el.offsetWidth / 2, hy: o.el.offsetTop + o.el.offsetHeight / 2, r: o.el.offsetWidth / 2, dx: objs[i]?.dx || 0, dy: objs[i]?.dy || 0, vx: 0, vy: 0, rot: 0, vr: 0 }));
    if (reduced) drawStatic();
  };

  const addPrint = (x, y, a, k) => { S.prints.push({ x, y, a, k, s: (k === "dog" ? 42 : 32) * sc, t: performance.now() }); if (S.prints.length > 120) S.prints.shift(); };
  const clearPrints = () => { const n = performance.now(); S.prints.forEach((p) => { p.clear = p.clear || n; }); };
  const input = () => { const n = performance.now(); if (S.idle) wake(n); S.lastInput = n; };
  const catTarget = () => ({ x: clamp(S.ptr.x, 0, W), y: clamp(S.ptr.y - (S.ptr.touch ? 50 : 0), 0, H) });
  const lensFocus = () => ({ x: S.ptr.x, y: S.ptr.y });
  const lensPos = () => ({ x: S.ptr.x, y: S.ptr.y - (S.ptr.touch ? 60 + S.lensR : 0) });
  const setMode = (m) => { if (S.mode === m || reduced) return; S.mode = m; if (m === "play") cat.hop = performance.now(); cb.onMode?.(m); };

  const boop = (n) => {
    const nose = dogNose();
    S.hearts.push({ x: (nose.x + cat.x) / 2, y: (nose.y + cat.y) / 2 - 10, t: n });
    dog.squash = n; cat.squash = n; dog.freeze = n + 1000; S.boopCool = n + 1800; dog.pounce = null; dog.vx = dog.vy = 0;
    cb.onBoop?.();
  };
  const dogNose = () => ({ x: dog.x + Math.cos(dog.a) * DL * 0.48, y: dog.y + Math.sin(dog.a) * DL * 0.48 });
  const pounce = (n) => {
    if (S.arriving || S.idle || S.mode !== "play" || dog.pounce || n < dog.freeze) return;
    const dx = cat.x - dog.x, dy = cat.y - dog.y, d = Math.hypot(dx, dy) || 1, reach = Math.min(d - DL * 0.4, 260 * sc);
    dog.pounce = { t: n, fx: dog.x, fy: dog.y, tx: dog.x + (dx / d) * reach, ty: dog.y + (dy / d) * reach };
    dog.a = dog.mA = Math.atan2(dy, dx);
  };

  const freeSpot = () => {
    for (let i = 0; i < 14; i++) {
      const a = Math.random() * TAU, r = (160 + Math.random() * 60) * sc, x = cat.x + Math.cos(a) * r, y = cat.y + Math.sin(a) * r, m = DL * 0.5;
      if (x < m || y < m + 40 || x > W - m || y > H - m) continue;
      if (rects.some((b) => x > b.l && x < b.r && y > b.t && y < b.b)) continue;
      if (objs.some((o) => Math.hypot(o.hx + o.dx - x, o.hy + o.dy - y) < o.r + DL * 0.45)) continue;
      return { x, y };
    }
    return { x: dog.x, y: dog.y };
  };
  const startIdle = (n) => {
    S.idle = true; S.idleT0 = n;
    const toDog = Math.atan2(dog.y - cat.y, dog.x - cat.x);
    cat.idleA = Math.abs(angDiff(toDog, cat.a)) < 1.2 ? cat.a + (angDiff(cat.a, toDog) >= 0 ? 0.7 : -0.7) : cat.a;
    dog.idle = { spot: freeSpot(), sub: "go", until: n + 800, spinA: dog.a, dir: 1, turns: 0, goal: 0, bursts: 0, acc: 0, seed: Math.random() * 9 };
  };
  const wake = (n) => {
    S.idle = false; cat.hop = n; cat.st = "run";
    if (dog.idle?.sub && dog.idle.sub !== "go") dog.a = dog.mA = dog.idle.spinA;
    dog.idle = null; dog.shake = n + 250; dog.ramp = 0; dog.vx = dog.vy = 0; dog.bow = 0;
  };

  // ---------- update ----------
  const updateCat = (dt, n) => {
    const p = S.ptr;
    if (S.idle || S.mode === "sniff") {
      cat.vx = cat.vy = cat.sp = 0;
      if (S.idle) { const k = Math.min(1, (n - S.idleT0) / 400); cat.a += angDiff(cat.idleA, cat.a) * k * 0.2; }
      return;
    }
    const px = cat.x, py = cat.y;
    if (!S.arriving && p.known && !(p.touch && p.lifted && !p.down)) { const t = catTarget(); cat.x = t.x; cat.y = t.y; }
    const vx = (cat.x - px) / dt, vy = (cat.y - py) / dt, f = 1 - Math.exp(-dt / 0.08);
    cat.vx += (vx - cat.vx) * f; cat.vy += (vy - cat.vy) * f; cat.sp = Math.hypot(cat.vx, cat.vy);
    if (cat.sp > 40) { cat.a += angDiff(Math.atan2(cat.vy, cat.vx), cat.a) * (1 - Math.exp(-dt / 0.12)); cat.st = "run"; cat.lastRun = n; }
    else if (cat.st === "run" && n - cat.lastRun > 140) cat.st = p.touch && p.lifted ? "sit" : "stand";
    if (p.touch && p.lifted && cat.st !== "run") cat.st = "sit";
    cat.ph += dt * (10 + Math.min(cat.sp, 1500) / 45);
    const dd = Math.hypot(dog.x - cat.x, dog.y - cat.y);
    cat.tailK += ((dd < 150 * sc ? 1.2 : 1) - cat.tailK) * (1 - Math.exp(-dt / 0.15));
    if (cat.st !== "run" && dd < 150 * sc && n > cat.nextHop) { cat.hop = n; cat.nextHop = n + 1600; }
    if (cat.st === "run" && n > cat.nextGl) { cat.gl = n + 300; cat.nextGl = n + 1000 + Math.random() * 1000; }
    const toDog = angDiff(Math.atan2(dog.y - cat.y, dog.x - cat.x), cat.a);
    cat.head += ((n < cat.gl ? clamp(toDog, -0.44, 0.44) : 0) - cat.head) * (1 - Math.exp(-dt / 0.07));
    const moved = Math.hypot(cat.x - px, cat.y - py);
    if (cat.st === "run" && moved < 400) {
      cat.dist += moved;
      const step = 24 * sc;
      for (let i = 0; i < 4 && cat.dist > step; i++) {
        cat.dist -= step; cat.side = -cat.side;
        const k = cat.dist / Math.max(moved, 1), bx = cat.x - (cat.x - px) * k, by = cat.y - (cat.y - py) * k;
        addPrint(bx - Math.cos(cat.a) * CL * 0.45 - Math.sin(cat.a) * cat.side * 3.5 * sc, by - Math.sin(cat.a) * CL * 0.45 + Math.cos(cat.a) * cat.side * 3.5 * sc, cat.a, "cat");
      }
    }
  };

  const dogStep = (dt) => {
    const spd = Math.hypot(dog.vx, dog.vy);
    dog.dist += spd * dt;
    const stride = 24 * sc;
    if (dog.dist > stride) {
      dog.dist -= stride; dog.side = -dog.side;
      const f = dog.side > 0 ? 0.2 : -0.12;
      addPrint(dog.x + Math.cos(dog.mA) * DL * f - Math.sin(dog.mA) * dog.side * DL * 0.1, dog.y + Math.sin(dog.mA) * DL * f + Math.cos(dog.mA) * dog.side * DL * 0.1, dog.mA, "dog");
    }
    dog.ph += dt * (spd / (stride * 0.9)) * Math.PI;
  };

  const steer = (dt, tx, ty, max, slow = 140) => {
    const dx = tx - dog.x, dy = ty - dog.y, d = Math.hypot(dx, dy) || 1;
    const want = max * clamp(d / (slow * sc), 0, 1);
    let ax = (dx / d) * want - dog.vx, ay = (dy / d) * want - dog.vy;
    const am = Math.hypot(ax, ay), lim = 1100 * sc * dt;
    if (am > lim) { ax *= lim / am; ay *= lim / am; }
    dog.vx += ax; dog.vy += ay;
    for (const b of rects) {
      if (dog.x > b.l && dog.x < b.r && dog.y > b.t && dog.y < b.b) {
        const e = [[dog.x - b.l, -1, 0], [b.r - dog.x, 1, 0], [dog.y - b.t, 0, -1], [b.b - dog.y, 0, 1]].sort((u, v) => u[0] - v[0])[0];
        dog.vx += e[1] * 1500 * dt; dog.vy += e[2] * 1500 * dt;
      }
    }
    const s = Math.hypot(dog.vx, dog.vy);
    if (s > 40) {
      const da = clamp(angDiff(Math.atan2(dog.vy, dog.vx), dog.mA), -5.5 * dt, 5.5 * dt);
      dog.mA += da; dog.vx = Math.cos(dog.mA) * s; dog.vy = Math.sin(dog.mA) * s;
    }
  };
  const moveDog = (dt) => {
    dog.x = clamp(dog.x + dog.vx * dt, DL * 0.3, W - DL * 0.3); dog.y = clamp(dog.y + dog.vy * dt, DL * 0.3, H - DL * 0.3);
    const s = Math.hypot(dog.vx, dog.vy);
    if (s > 25) dog.a += angDiff(dog.mA, dog.a) * (1 - Math.exp(-dt / 0.08));
  };

  const updateDogIdle = (dt, n) => {
    const I = dog.idle;
    if (I.sub === "go") {
      steer(dt, I.spot.x, I.spot.y, 220 * sc, 60); moveDog(dt); dogStep(dt);
      if (n > I.until || Math.hypot(I.spot.x - dog.x, I.spot.y - dog.y) < 8) { I.sub = "notice"; I.until = n + 400; dog.vx = dog.vy = 0; I.spinA = dog.a; }
      return;
    }
    dog.vx = dog.vy = 0;
    if (I.sub === "notice") { dog.head += (1.1 - dog.head) * 0.2; if (n > I.until) { I.sub = "spin"; I.goal = 2 + Math.round(Math.random()); I.turns = 0; } return; }
    if (I.sub === "spin") {
      const w = TAU * 1.5 * (1 + 0.15 * Math.sin(n / 170 + I.seed)) * dt;
      I.spinA += I.dir * w; I.turns += w / TAU; I.acc += w; dog.ph += dt * 26;
      if (I.acc >= Math.PI / 2) {
        I.acc -= Math.PI / 2;
        addPrint(dog.x + Math.cos(I.spinA) * DL * 0.3, dog.y + Math.sin(I.spinA) * DL * 0.3, I.spinA + (I.dir * Math.PI) / 2, "dog");
      }
      if (I.turns >= I.goal) { I.bursts += 1; I.sub = "pause"; I.until = n + 600 + Math.random() * 400; }
      return;
    }
    if (I.sub === "pause" && n > I.until) {
      if (I.bursts >= 3) { I.sub = "dizzy"; I.until = n + 1200; } else { if (Math.random() < 0.5) I.dir = -I.dir; I.sub = "spin"; I.goal = 2 + Math.round(Math.random()); I.turns = 0; }
    } else if (I.sub === "dizzy" && n > I.until) { I.sub = "flop"; I.until = n + 1500; }
    else if (I.sub === "flop" && n > I.until) { I.sub = "hop"; I.until = n + 250; }
    else if (I.sub === "hop" && n > I.until) { I.sub = "spin"; I.bursts = 0; I.goal = 2 + Math.round(Math.random()); I.turns = 0; }
  };

  const updateDog = (dt, n) => {
    if (S.idle) return updateDogIdle(dt, n);
    const toCat = Math.atan2(cat.y - dog.y, cat.x - dog.x), dCat = Math.hypot(cat.x - dog.x, cat.y - dog.y);
    if (S.mode === "sniff") {
      const l = lensFocus(); dog.vx *= Math.exp(-dt * 6); dog.vy *= Math.exp(-dt * 6); moveDog(dt);
      dog.a += angDiff(Math.atan2(l.y - dog.y, l.x - dog.x), dog.a) * (1 - Math.exp(-dt / 0.3));
      dog.head *= 0.9; return;
    }
    if (dog.pounce) {
      const k = Math.min(1, (n - dog.pounce.t) / 350), e = ease(k);
      const nx = dog.pounce.fx + (dog.pounce.tx - dog.pounce.fx) * e, ny = dog.pounce.fy + (dog.pounce.ty - dog.pounce.fy) * e;
      dog.vx = (nx - dog.x) / dt; dog.vy = (ny - dog.y) / dt; dog.x = nx; dog.y = ny; dog.scale = 1 + 0.15 * Math.sin(Math.PI * k);
      if (k >= 1) {
        dog.scale = 1; dog.pounce = null;
        const no = dogNose();
        if (Math.hypot(no.x - cat.x, no.y - cat.y) < 60 * sc) boop(n); else { dog.shake = n + 420; dog.vx *= 0.3; dog.vy *= 0.3; }
      }
      return;
    }
    dog.ramp = Math.min(1, dog.ramp + dt / 0.4);
    if (S.arriving) { dogStep(dt); return; }
    if (n < dog.freeze || n < dog.shake) {
      dog.vx *= Math.exp(-dt * 7); dog.vy *= Math.exp(-dt * 7); moveDog(dt); dogStep(dt);
      if (n < dog.shake) dog.head = Math.sin(n / 26) * 0.45;
      return;
    }
    const tx = cat.x - Math.cos(toCat) * 70 * sc, ty = cat.y - Math.sin(toCat) * 70 * sc;
    const bowing = n < dog.bow;
    steer(dt, tx, ty, bowing ? 0 : 420 * sc * dog.ramp); moveDog(dt); dogStep(dt);
    const s = Math.hypot(dog.vx, dog.vy);
    if (s < 25) dog.a += angDiff(toCat, dog.a) * (1 - Math.exp(-dt / 0.4));
    const sniff = s < 30 && dCat < 120 * sc;
    const hTarget = clamp(angDiff(toCat, dog.a), -0.52, 0.52) + (sniff ? Math.sin(n / 90) * 0.22 : 0);
    dog.head += (hTarget - dog.head) * (1 - Math.exp(-dt / 0.08));
    if (sniff && n > dog.nextPuff) { const no = dogNose(); dog.puffs.push({ x: no.x, y: no.y, t: n, a: dog.a + (Math.random() - 0.5) }); dog.nextPuff = n + 320; }
    if (cat.st !== "run" && dCat < 150 * sc) dog.nearT += dt; else dog.nearT = 0;
    if (dog.nearT > 2 && n > dog.nextBow) { dog.bow = n + 1500; dog.nextBow = n + 6500; dog.nearT = 0; }
    const no = dogNose();
    if (Math.hypot(no.x - cat.x, no.y - cat.y) < 40 * sc && n > S.boopCool) boop(n);
  };

  const updateObjs = (dt) => {
    const ds = Math.hypot(dog.vx, dog.vy);
    for (const o of objs) {
      if (!reduced) {
        const ox = o.hx + o.dx, oy = o.hy + o.dy, dx = ox - dog.x, dy = oy - dog.y, d = Math.hypot(dx, dy), min = o.r * 0.8 + DL * 0.26;
        if (d < min && d > 0.1) { const im = (min - d) * 6 + ds * 0.2; o.vx += (dx / d) * im; o.vy += (dy / d) * im; o.vr += ((dog.vx * dy - dog.vy * dx) / (d * 40)) * 6; }
      }
      o.vx += -o.dx * 2.2 * dt; o.vy += -o.dy * 2.2 * dt; o.vr += -o.rot * 2 * dt;
      const fr = Math.exp(-dt * 3.2); o.vx *= fr; o.vy *= fr; o.vr *= Math.exp(-dt * 2.5);
      o.dx = clamp(o.dx + o.vx * dt, -o.hx + o.r, W - o.hx - o.r); o.dy = clamp(o.dy + o.vy * dt, -o.hy + o.r, H - o.hy - o.r); o.rot += o.vr * dt;
      const tf = `translate(${o.dx.toFixed(1)}px,${o.dy.toFixed(1)}px) rotate(${o.rot.toFixed(1)}deg)`;
      if (tf !== o.tf) { o.tf = tf; o.el.style.transform = tf; o.clones?.forEach((c) => { if (c) c.style.transform = tf; }); }
      const lift = S.mode === "play" && cat.alpha > 0.5 && Math.hypot(o.hx + o.dx - cat.x, o.hy + o.dy - cat.y) < o.r;
      if (lift !== o.lift) { o.lift = lift; o.el.classList.toggle("is-lift", lift); }
    }
  };

  // ---------- draw ----------
  const drawDog = (c, n) => {
    const I = S.idle ? dog.idle : null, sq = Math.max(0, 1 - (n - dog.squash) / 180);
    const sub = I?.sub;
    const pose = sub === "flop" ? "dog_star" : sub && sub !== "go" ? "dog_c" : S.mode === "sniff" ? "dog_sit" : n < dog.bow ? "dog_bow" : null;
    const k = dog.scale * (1 - 0.12 * Math.sin(Math.PI * sq)) * (sub === "hop" ? 1 + 0.12 * Math.sin(Math.PI * (1 - (I.until - n) / 250)) : 1);
    let a = dog.a;
    if (sub && sub !== "go") a = I.spinA + (sub === "dizzy" ? Math.sin(n / 70) * 0.15 : 0);
    if (pose) {
      const im = sp[pose], L = (pose === "dog_bow" ? DL * 1.05 : pose === "dog_star" ? DL * 0.95 : DL * 0.72) * k;
      const w = (im.width / Math.max(im.width, im.height)) * L, h = (im.height / Math.max(im.width, im.height)) * L;
      const bounce = pose === "dog_bow" ? 1 + 0.05 * Math.abs(Math.sin(n / 110)) : 1;
      drawShadow(c, shadow, dog.x, dog.y, w * 0.9, h * 0.9, a + Math.PI / 2, dog.pounce ? 1.3 : 1);
      c.save(); c.translate(dog.x, dog.y); c.rotate(a + Math.PI / 2 + (pose === "dog_c" ? Math.sin(dog.ph) * 0.03 : 0)); c.scale(bounce, bounce); c.drawImage(im, -w / 2, -h / 2, w, h); c.restore();
      if (sub === "spin") drawWhoosh(c, dog.x, dog.y, Math.max(w, h) * 0.55, I.spinA, I.dir);
      if (sub === "dizzy") drawStars(c, dog.x + Math.cos(a) * h * 0.3, dog.y + Math.sin(a) * h * 0.3, n / 1000);
      return;
    }
    const b = sp.dog_body, L = DL * k, w = (b.width / b.height) * L, spd = Math.hypot(dog.vx, dog.vy), run = clamp(spd / 200, 0, 1);
    drawShadow(c, shadow, dog.x, dog.y, w, L * 0.78, a + Math.PI / 2, dog.pounce ? 1.35 : 1);
    c.save(); c.translate(dog.x, dog.y); c.rotate(a + Math.PI / 2);
    const amp = L * 0.075 * run, s1 = Math.sin(dog.ph), s2 = Math.sin(dog.ph + Math.PI), col = "#C99247";
    drawLeg(c, -w * 0.33, -L * 0.17 - s1 * amp, L * 0.045, col); drawLeg(c, w * 0.33, -L * 0.17 - s2 * amp, L * 0.045, col);
    drawLeg(c, -w * 0.33, L * 0.2 - s2 * amp, L * 0.045, col); drawLeg(c, w * 0.33, L * 0.2 - s1 * amp, L * 0.045, col);
    const near = Math.hypot(cat.x - dog.x, cat.y - dog.y) < 200 * sc;
    c.save(); c.translate(0, L * 0.26); c.rotate(Math.sin(n / (near || n < dog.bow ? 45 : 85)) * 0.38); c.translate(0, -L * 0.26); c.drawImage(sp.dog_tail, -w / 2, -L / 2, w, L); c.restore();
    c.drawImage(b, -w / 2, -L / 2, w, L);
    c.save(); c.translate(0, -L * 0.21); c.rotate(dog.head); c.scale(1 + 0.03 * Math.sin(dog.ph * 2) * run, 1); c.translate(0, L * 0.21); c.drawImage(sp.dog_head, -w / 2, -L / 2, w, L); c.restore();
    c.restore();
  };
  const drawPuffs = (c, n) => {
    dog.puffs = dog.puffs.filter((p) => n - p.t < 600);
    c.save(); c.fillStyle = "#fff";
    for (const p of dog.puffs) { const k = (n - p.t) / 600; c.globalAlpha = 0.55 * (1 - k); c.beginPath(); c.arc(p.x + Math.cos(p.a) * k * 14, p.y + Math.sin(p.a) * k * 14, 2 + k * 3, 0, TAU); c.fill(); }
    c.restore();
  };
  const drawCat = (c, n) => {
    const vis = S.mode === "sniff" || S.idle || !S.ptr.known || S.ptr.touch || (S.ptr.inside && !S.ptr.over);
    cat.alpha += ((vis ? 1 : 0) - cat.alpha) * 0.25;
    if (cat.alpha < 0.02) return;
    const sq = Math.max(0, 1 - (n - cat.squash) / 180), hk = clamp((n - cat.hop) / 200, 0, 1);
    const k = (1 - 0.12 * Math.sin(Math.PI * sq)) * (hk < 1 ? 1 + 0.12 * Math.sin(Math.PI * hk) : 1);
    c.save(); c.globalAlpha = cat.alpha; c.translate(cat.x, cat.y); c.rotate(cat.a + Math.PI / 2); c.scale(k, k);
    const it = S.idle ? (n - S.idleT0) / 1000 : -1;
    const sitPose = S.mode === "sniff" || cat.st === "sit" || it >= 0.4;
    if (sitPose) {
      let im = sp.cat_sit, bob = 0, mirror = false, tongue = false;
      if (it >= 0.8) {
        const lt = (it - 0.8) % 2, loop = Math.floor((it - 0.8) / 2);
        mirror = Math.floor(loop / 3) % 2 === 1;
        if (lt < 1) { im = sp.cat_lick; bob = Math.sin((lt / 0.25) * Math.PI) * CL * 0.03; tongue = lt % 0.25 < 0.08; }
      }
      const fade = it >= 0 && it < 0.8 ? clamp((it - 0.4) / 0.4, 0, 1) : 1;
      const h = CL * 0.66, w = (im.width / im.height) * h;
      drawShadow(c, shadow, 0, h * 0.5, w * 0.9, h * 0.9, 0, 0.9);
      if (fade < 1) { c.save(); c.globalAlpha *= 1 - fade; drawRunner(c, n, 0); c.restore(); c.globalAlpha = cat.alpha * fade; }
      c.save(); if (mirror) c.scale(-1, 1); c.drawImage(im, -w / 2, bob, w, h);
      if (tongue && im === sp.cat_lick) { c.fillStyle = "#FF8FA8"; c.beginPath(); c.ellipse(0, h * 0.42 + bob, 2.4 * sc, 3 * sc, 0, 0, TAU); c.fill(); }
      c.restore();
    } else drawRunner(c, n, 1);
    c.restore();
  };
  const drawRunner = (c, n, shade) => {
    const L = CL, w = (sp.cat_body.width / sp.cat_body.height) * L, run = cat.st === "run" ? clamp(cat.sp / 200, 0.4, 1) : 0;
    if (shade) drawShadow(c, shadow, 0, L * 0.45, w * 1.6, L * 0.8, 0, 0.85);
    c.save(); c.scale(1 - 0.08 * run, 1 + 0.08 * run);
    const amp = L * 0.09 * run, s = Math.sin(cat.ph), col = "#D98B46";
    drawLeg(c, -w * 0.42, L * 0.27 - s * amp, L * 0.05, col); drawLeg(c, w * 0.42, L * 0.27 - s * amp, L * 0.05, col);
    drawLeg(c, -w * 0.42, L * 0.6 + s * amp, L * 0.05, col); drawLeg(c, w * 0.42, L * 0.6 + s * amp, L * 0.05, col);
    c.save(); c.translate(0, L * 0.69); c.rotate(run ? Math.sin(cat.ph * 0.5) * 0.06 : Math.sin(n / 500) * 0.3); c.scale(cat.tailK, 1); c.translate(0, -L * 0.69); c.drawImage(sp.cat_tail, -w / 2, 0, w, L); c.restore();
    c.drawImage(sp.cat_body, -w / 2, 0, w, L);
    c.save(); c.translate(0, L * 0.18); c.rotate(cat.head); c.translate(0, -L * 0.18); c.drawImage(sp.cat_head, -w / 2, 0, w, L); c.restore();
    c.restore();
  };
  const drawHearts = (c, n) => {
    S.hearts = S.hearts.filter((h) => n - h.t < 900);
    for (const h of S.hearts) { const k = (n - h.t) / 900; drawHeart(c, h.x, h.y - k * 30, (0.6 + Math.min(1, k * 4) * 0.6) * (mobile ? 0.85 : 1), 1 - Math.max(0, k - 0.6) / 0.4); }
  };
  const night = () => document.documentElement.dataset.theme === "dark";

  const drawLens = (dt) => {
    S.lensK = clamp(S.lensK + (S.mode === "sniff" ? 1 : -1) * (dt / 0.2), 0, 1);
    const el = R.lens;
    if (S.lensK <= 0.001) { if (el.style.display !== "none") el.style.display = "none"; return; }
    const D = Math.round(Math.max(CL * 0.6, S.lensR * 2 * S.lensK)), p = lensPos(), f = lensFocus();
    el.style.display = "block"; el.style.width = el.style.height = `${D}px`; el.style.transform = `translate(${p.x - D / 2}px,${p.y - D / 2}px)`;
    R.lensWorlds.forEach((w) => { if (w) { w.style.width = `${W}px`; w.style.height = `${H}px`; w.style.transform = `translate(${D / 2 - 2 * f.x}px,${D / 2 - 2 * f.y}px) scale(2)`; } });
    const px = D * dpr;
    [[R.lensPrints, R.prints], [R.lensDog, R.dog], [R.lensCat, R.cat]].forEach(([dst, src]) => {
      if (dst.width !== px) { dst.width = dst.height = px; dst.style.width = dst.style.height = `${D}px`; }
      const x = dst.getContext("2d"); x.clearRect(0, 0, px, px);
      x.drawImage(src, (f.x - D / 4) * dpr, (f.y - D / 4) * dpr, (D / 2) * dpr, (D / 2) * dpr, 0, 0, px, px);
    });
    lensD = D;
  };

  const frame = (n) => {
    const dt = Math.min(0.05, Math.max(0.001, (n - last) / 1000)); last = n;
    if (S.arriving) arrive(n);
    else if (!S.idle && n - S.lastInput > IDLE_MS) startIdle(n);
    updateCat(dt, n); updateDog(dt, n); updateObjs(dt);
    S.prints = S.prints.filter((p) => n - p.t < 6000 && !(p.clear && n - p.clear > 300));
    const nt = night();
    cx.p.clearRect(0, 0, W, H); if (nt) drawFlies(cx.p, S.flies, n / 1000, W, H); drawPrints(cx.p, S.prints, n, stamps, nt);
    cx.d.clearRect(0, 0, W, H); drawDog(cx.d, n); drawPuffs(cx.d, n);
    cx.c.clearRect(0, 0, W, H); drawCat(cx.c, n); drawHearts(cx.c, n);
    drawLens(dt);
    if (R.bubble) R.bubble.style.transform = `translate(${cat.x}px,${cat.y - 24}px)`;
    if (n - statT > 120) {
      statT = n;
      const ds = root.dataset;
      ds.cat = S.idle ? (n - S.idleT0 > 800 ? "lick" : "sit") : cat.alpha < 0.5 ? "hidden" : cat.st;
      ds.dog = S.idle ? `idle-${dog.idle.sub}` : S.mode === "sniff" ? "watch" : dog.pounce ? "pounce" : n < dog.bow ? "bow" : n < dog.freeze ? "boop" : Math.hypot(dog.vx, dog.vy) > 30 ? "chase" : "sniff";
      ds.idle = S.idle ? "true" : "false"; ds.mode = S.mode; ds.prints = String(S.prints.length); ds.arrived = S.arriving ? "false" : "true"; ds.lens = String(lensD);
      ds.catX = cat.x.toFixed(0); ds.catY = cat.y.toFixed(0); ds.dogX = dog.x.toFixed(0); ds.dogY = dog.y.toFixed(0);
      ds.cursor = S.arriving || reduced ? "auto" : "none";
    }
    raf = requestAnimationFrame(frame);
  };

  const arrive = (n) => {
    const t = (n - S.arrT0) / 1000, mx = W / 2, my = H * (mobile ? 0.5 : 0.56);
    if (t < 1) {
      const e = ease(t);
      cat.x = W + 30 + (mx + 34 * sc - W - 30) * e; cat.y = H * 0.92 + (my - H * 0.92) * e;
      dog.x = -60 + (mx - 70 * sc + 60) * e; dog.y = H * 0.92 + (my - H * 0.92) * e;
      dog.vx = (mx - 70 * sc + 60) * 3 * (1 - t) ** 2; dog.vy = (my - H * 0.92) * 3 * (1 - t) ** 2;
      dog.a = dog.mA = Math.atan2(dog.vy, dog.vx); cat.a = Math.atan2(my - H * 0.92, mx - W);
      S.ptr.lifted = true;
    } else if (!S.metBoop) {
      S.metBoop = true; boop(n); cb.onArriveBoop?.();
      S.meet = { x: cat.x, y: cat.y };
    } else if (t < 1.5) {
      if (S.ptr.known && !S.ptr.touch) { const k = ease((t - 1) / 0.5), tg = catTarget(); cat.x = S.meet.x + (tg.x - S.meet.x) * k; cat.y = S.meet.y + (tg.y - S.meet.y) * k; }
    } else { S.arriving = false; S.lastInput = n; S.ptr.lifted = S.ptr.touch || !S.ptr.known; cb.onArrived?.(); return; }
    if (S.ptr.known && !S.ptr.touch && t >= 1) S.ptr.lifted = false;
  };

  const drawStatic = () => {
    if (!sp) return;
    [cx.p, cx.d, cx.c].forEach((x) => x.clearRect(0, 0, W, H));
    const x = W * (mobile ? 0.42 : 0.58), y = H * (mobile ? 0.5 : 0.6), im = sp.dog_sleep, L = DL * 0.8, w = L, h = (im.height / im.width) * L;
    drawShadow(cx.d, shadow, x, y, w * 0.9, h * 0.9); cx.d.drawImage(im, x - w / 2, y - h / 2, w, h);
    const ci = sp.cat_sit, ch = CL * 0.7, cw = (ci.width / ci.height) * ch;
    drawShadow(cx.c, shadow, x + w * 0.62, y, cw, ch); cx.c.drawImage(ci, x + w * 0.62 - cw / 2, y - ch / 2, cw, ch);
    Object.assign(root.dataset, { cat: "sit", dog: "sleep", arrived: "true", idle: "false", mode: "play", cursor: "auto", prints: "0" });
  };

  // ---------- input ----------
  const local = (e) => { const r = root.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
  const onMove = (e) => {
    const p = local(e);
    if (e.pointerType === "touch") {
      if (!S.ptr.down) return;
      if (Math.hypot(p.x - S.ptr.down.x, p.y - S.ptr.down.y) > 10) { S.ptr.down.moved = true; clearTimeout(S.lp); }
    } else { S.ptr.touch = false; S.ptr.over = isUI(e.target); S.ptr.inside = true; }
    S.ptr.x = p.x; S.ptr.y = p.y; S.ptr.known = true; input();
  };
  const onDown = (e) => {
    input();
    if (reduced) return;
    const p = local(e);
    if (e.pointerType === "touch") {
      if (isUI(e.target) || e.target !== R.area) return;
      R.area.setPointerCapture?.(e.pointerId);
      Object.assign(S.ptr, { x: p.x, y: p.y, known: true, inside: true, touch: true, lifted: false, down: { x: p.x, y: p.y, t: performance.now(), moved: false } });
      if (!S.arriving && S.mode === "play") { const t = catTarget(); cat.x = t.x; cat.y = t.y; }
      clearTimeout(S.lp);
      S.lp = setTimeout(() => { if (S.ptr.down && !S.ptr.down.moved) { S.lensHeld = true; setMode("sniff"); } }, 480);
    } else if (!isUI(e.target) && e.button === 0) pounce(performance.now());
  };
  const onUp = (e) => {
    if (e.pointerType !== "touch" || !S.ptr.down) return;
    clearTimeout(S.lp);
    const d = S.ptr.down; S.ptr.down = null; S.ptr.lifted = true;
    if (S.lensHeld) { S.lensHeld = false; setMode("play"); } else if (!d.moved && performance.now() - d.t < 300) pounce(performance.now());
  };
  const onLeave = (e) => { if (e.pointerType !== "touch") S.ptr.inside = false; };
  const onKey = (e) => {
    input();
    if (!seen || typing(e.target) || e.ctrlKey || e.metaKey || e.altKey || reduced) return;
    if (e.key === "Delete" || e.key === "Backspace") { clearPrints(); e.preventDefault(); }
    else if (e.key === "s" || e.key === "S") setMode(S.mode === "play" ? "sniff" : "play");
    else if (e.key === "+" || e.key === "=") S.lensR = Math.min(140, S.lensR + 10);
    else if (e.key === "-" || e.key === "_") S.lensR = Math.max(50, S.lensR - 10);
  };
  const sc_ = document.getElementById("frame-scroll");
  const apply = () => {
    const on = seen && !document.hidden && !dead && !reduced && !!sp;
    if (on && !raf) { last = performance.now(); S.lastInput = last; raf = requestAnimationFrame(frame); }
    if (!on && raf) { cancelAnimationFrame(raf); raf = 0; }
    root.dataset.paused = on || reduced ? "false" : "true";
  };
  root.addEventListener("pointermove", onMove); root.addEventListener("pointerdown", onDown); root.addEventListener("pointerleave", onLeave);
  window.addEventListener("pointerup", onUp); window.addEventListener("pointercancel", onUp); window.addEventListener("keydown", onKey);
  window.addEventListener("wheel", input, { passive: true }); sc_?.addEventListener("scroll", input, { passive: true });
  const ro = new ResizeObserver(size); ro.observe(root);
  const io = new IntersectionObserver(([e]) => { seen = e.isIntersecting; apply(); }, { threshold: 0.05 });
  io.observe(root); document.addEventListener("visibilitychange", apply);
  size();
  loadSprites().then((s) => {
    if (dead) return; sp = s;
    cat.x = W + 40; cat.y = H * 0.92; dog.x = -60; dog.y = H * 0.92;
    S.arrT0 = performance.now();
    if (reduced) drawStatic(); else { S.lastInput = S.arrT0; apply(); }
  });

  return {
    setMode, clearPrints,
    destroy() {
      dead = true; cancelAnimationFrame(raf); raf = 0; clearTimeout(S.lp); ro.disconnect(); io.disconnect();
      root.removeEventListener("pointermove", onMove); root.removeEventListener("pointerdown", onDown); root.removeEventListener("pointerleave", onLeave);
      window.removeEventListener("pointerup", onUp); window.removeEventListener("pointercancel", onUp); window.removeEventListener("keydown", onKey);
      window.removeEventListener("wheel", input); sc_?.removeEventListener("scroll", input); document.removeEventListener("visibilitychange", apply);
    },
  };
};
