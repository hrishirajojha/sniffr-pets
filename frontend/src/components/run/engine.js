const TAU = Math.PI * 2, DEG = Math.PI / 180;
const POSE = {
  stand: { by: 0, pitch: 0, hr: 0, ear: 0, tail: 35, fu: 0, fl: 0, bu: -14, bl: 26 },
  bow: { by: 8, pitch: 16, hr: -18, ear: 10, tail: 60, fu: -62, fl: 8, bu: -6, bl: 14 },
  sit: { by: 14, pitch: -30, hr: 26, ear: 0, tail: 8, fu: 30, fl: 0, bu: -62, bl: 100 },
  flop: { by: 36, pitch: 0, hr: 14, ear: 18, tail: -8, fu: -82, fl: 0, bu: 80, bl: -8 },
  lean: { by: 10, pitch: -9, hr: 6, ear: 0, tail: 18, fu: -22, fl: 0, bu: -40, bl: 66 },
};
const PIV = { f1: [116, 72], f2: [120, 72], b1: [62, 68], b2: [66, 68] };
const rot = (x, y, a, cx, cy) => { const r = a * DEG, c = Math.cos(r), s = Math.sin(r); return [cx + (x - cx) * c - (y - cy) * s, cy + (x - cx) * s + (y - cy) * c]; };
const bounce = (u) => { const n = 7.5625, d = 2.75; if (u < 1 / d) return n * u * u; if (u < 2 / d) { u -= 1.5 / d; return n * u * u + .75; } if (u < 2.5 / d) { u -= 2.25 / d; return n * u * u + .9375; } u -= 2.625 / d; return n * u * u + .984375; };
const rnd = (a, b) => a + Math.random() * (b - a);
const ease = (dt, k) => 1 - Math.exp(-dt * k);

export function createRun(root, { reduced }) {
  const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)];
  const mkDog = (id, ph) => {
    const el = q(`[data-rh="${id}"]`), j = {};
    el.querySelectorAll("[data-j]").forEach((n) => { j[n.dataset.j] = n; });
    return { id, el, j, x: -999, y: 0, dir: 1, gait: 0, g: 0, ph, pose: "stand", cur: { ...POSE.stand }, hop: 0, hopT: -1, hopH: 0, hopD: .4, bowT: 0, woof: 0, wagFast: false, kick: false, proud: false, mx: 0, my: 0 };
  };
  const A = mkDog("dog-a", 0), B = mkDog("dog-b", 0.12 / 0.36), dogs = [A, B];
  const letterEls = qa("[data-rh-l]"), pawEl = q('[data-rh="paw"]'), stickEl = q('[data-rh="stick"]'), woofEls = qa(".rh-woof");
  const layers = [[q('[data-rh="trees"]'), 4], [q('[data-rh="hill"]'), 8], [q('[data-rh="blades"]'), 14]];
  const L = letterEls.map((el) => ({ el, p: 0, v: 0, w: 0, wv: 0, mode: 0, delay: 0, tilt: rnd(-2.5, 2.5), dirty: true }));
  const bits = qa(".rh-bit").map((el) => ({ el, life: 0, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0 }));
  const S = { W: 0, H: 0, line: 0, s: 1, mobile: false, v: 700, home: 0, lx: [], iA: 0, iB: 0, pA: 0, pB: 0, t: 0, phase: "intro", next: 0, paw: -1, pawDelay: -1, stick: null, sw: 1, px: 0, pxT: 0, pxDrawn: 0 };
  let script = null, raf = 0, last = 0, visible = true, onscreen = true;

  const textEl = q(".rh-text");
  const offY = (el) => { let y = 0; while (el && el !== root) { y += el.offsetTop; el = el.offsetParent; } return y; };
  const offX = (el) => { let x = 0; while (el && el !== root) { x += el.offsetLeft; el = el.offsetParent; } return x; };
  const measure = () => {
    S.W = root.clientWidth; S.H = root.clientHeight; S.mobile = S.W < 768; S.s = S.mobile ? .63 : S.W < 1100 ? .8 : 1;
    S.line = S.H * .68; S.lx = letterEls.map((l) => offX(l) + l.offsetWidth / 2);
    S.iA = S.line + (S.mobile ? 34 : 22); S.iB = S.iA + (S.mobile ? 12 : 30 * S.s);
    const gap = S.mobile ? 12 : 24, top = offY(textEl) - 6;
    S.pB = Math.max(S.line + (S.mobile ? 30 : 40), Math.min(S.line + (S.mobile ? 74 : 64), top)); S.pA = S.pB - gap;
    S.v = S.mobile ? 440 : Math.max(560, (S.W + 400) / 2.6);
    S.home = Math.min(S.W - 145 * S.s, S.lx[5] + letterEls[5].offsetWidth / 2 + 84 * S.s);
    stickEl.setAttribute("stroke-width", Math.max(4.5, 7 * S.s));
  };

  const complete = () => root.classList.add("is-done");
  const hop = (d, h, dur) => { d.hopT = 0; d.hopH = h; d.hopD = dur; };
  const kickUp = (x, y) => {
    let n = 9; const k = .6 + .4 * S.s;
    for (const b of bits) { if (b.life > 0) continue; b.life = .6; b.x = x + rnd(-10, 6); b.y = y - 3; b.vx = -rnd(70, 260) * k; b.vy = -rnd(150, 360) * k; b.r = rnd(0, 360); b.vr = rnd(-500, 500); if (!--n) break; }
  };
  const pop = (i) => { L[i].mode = 1; L[i].v = 0; kickUp(S.lx[i] - 8 * S.s, A.y); if (i === 5) S.pawDelay = .3; };
  const trigger = () => { while (S.next < 6 && A.x - 30 * S.s >= S.lx[S.next]) pop(S.next++); };
  const resetDog = (d) => { d.pose = "stand"; d.gait = 0; d.hop = 0; d.hopT = -1; d.wagFast = false; d.kick = false; d.proud = false; };

  const rest = () => (S.mobile ? "flop" : "stand");
  function* wait(s) { let t = 0; while (t < s) t += yield; }
  function* seq(...gs) { for (const g of gs) yield* g; }
  function* par(...gs) { gs.forEach((g) => g.next()); let live = gs; while (live.length) { const dt = yield; live = live.filter((g) => !g.next(dt).done); } }
  function* go(d, tx, v, gait = 1, li = -1) {
    if (Math.abs(tx - d.x) < 2) return;
    const lx = S.lx[li]; let hopped = false, bumped = false;
    d.dir = tx > d.x ? 1 : -1; d.gait = gait;
    for (;;) {
      const dt = yield, rem = Math.abs(tx - d.x), ahead = (lx - d.x) * d.dir;
      if (!hopped && ahead > 0 && ahead < v * .25) { hopped = true; hop(d, 110 * S.s, .5); }
      if (hopped && !bumped && ahead <= 0) { bumped = true; L[li].wv = d.dir * 60; }
      const st = v * (li < 0 ? Math.min(1, .3 + rem / (150 * S.s)) : 1) * dt;
      if (rem <= st) { d.x = tx; break; }
      d.x += d.dir * st;
    }
    d.gait = 0;
  }
  function* regroup() {
    yield* par(go(A, S.home, S.v * .6), go(B, S.home + 50 * S.s, S.v * .6));
    A.dir = B.dir = -1; dogs.forEach((d) => { resetDog(d); d.pose = rest(); }); S.stick = null;
  }
  function* tug() {
    const s = S.s, bx = Math.min(S.W - 95 * s, S.home + 70 * s), ax = bx - 176 * s;
    yield* par(go(A, ax, S.v * .4, .55), go(B, bx, S.v * .4, .55));
    A.dir = 1; B.dir = -1; S.stick = null; A.pose = B.pose = "lean";
    let t = 0; while (t < 2.7) { t += yield; const o = 16 * s * Math.sin(TAU * t / .9); A.x = ax + o; B.x = bx + o; }
    const [w, l] = Math.random() < .5 ? [A, B] : [B, A];
    A.pose = B.pose = "stand"; S.stick = w; hop(l, 14 * s, .3);
    yield* wait(.35);
    w.proud = true;
    const tx = Math.max(90 * s, S.home - 420 * s);
    yield* par(go(w, tx, S.v * .38, .6), seq(wait(.5), go(l, tx + 95 * s, S.v * .7)));
    w.proud = false;
  }
  function* leap() {
    const s = S.s, v = S.v * .7, pick = [1, 2, 3, 4].sort(() => Math.random() - .5), left = Math.max(85 * s, S.lx[0] - 40 * s);
    S.stick = A;
    yield* par(go(A, left, v, 1, pick[0]), seq(wait(.14), go(B, left + 50 * s, v, 1, pick[0])));
    yield* wait(.25);
    const li = Math.random() < .6 ? pick[1] : -1;
    yield* par(go(A, S.home, v, 1, li), seq(wait(.14), go(B, S.home + 50 * s, v, 1, li)));
  }
  function* bow() {
    const s = S.s; S.stick = B;
    yield* go(A, S.home - 115 * s, S.v * .4, .55);
    A.dir = 1; A.pose = "bow"; A.wagFast = true;
    for (let i = 0; i < 3; i++) {
      hop(B, 26 * s, .28); const step = (i % 2 ? -1 : 1) * 22 * s; let t = 0;
      while (t < .28) { const dt = yield; t += dt; B.x += step * dt / .28; }
      yield* wait(.12);
    }
    A.pose = "stand"; A.wagFast = false;
    const tx = Math.max(90 * s, S.home - 460 * s);
    yield* par(seq(go(B, tx, S.v * .7), go(B, S.home + 50 * s, S.v * .7)), seq(wait(.3), go(A, tx + 70 * s, S.v * .72), go(A, S.home, S.v * .72)));
  }
  function* flop() {
    const s = S.s, tx = Math.max(90 * s, Math.min(S.W * .5, S.home - 200 * s));
    S.stick = A;
    yield* par(go(A, tx, S.v * .5), go(B, tx + 135 * s, S.v * .5));
    A.pose = B.pose = "flop"; A.kick = B.kick = true;
    yield* wait(2.3);
    dogs.forEach((d) => { d.pose = "stand"; d.kick = false; hop(d, 24 * s, .32); });
    yield* wait(.5);
  }
  const SCENES = [tug, leap, bow, flop];
  function* loop() {
    let prev = -1;
    for (;;) {
      yield* wait(rnd(2, 4));
      let i; do { i = Math.floor(Math.random() * 4); } while (i === prev);
      prev = i; root.dataset.scene = SCENES[i].name;
      if (S.mobile) { A.pose = B.pose = "stand"; yield* wait(.35); }
      yield* SCENES[i]();
      yield* regroup();
      root.dataset.scene = "rest";
    }
  }
  function* intro() {
    S.phase = "intro"; S.stick = null; S.next = 0; S.paw = -1; S.pawDelay = -1;
    L.forEach((l) => { l.mode = 0; l.p = 0; l.v = 0; l.dirty = true; });
    dogs.forEach((d) => { resetDog(d); d.dir = 1; d.gait = 1; d.g = 1; });
    A.y = S.iA; B.y = S.iB; A.x = -110 * S.s; B.x = A.x - 50 * S.s;
    yield* wait(.3);
    while (A.x < S.W + 230 * S.s) { const dt = yield; A.x += S.v * dt; B.x = A.x - 50 * S.s; trigger(); }
    yield* wait(.8);
    A.y = S.pA; B.y = S.pB; A.x = S.W + 130 * S.s; B.x = A.x + 50 * S.s;
    yield* regroup();
    S.phase = "play"; root.dataset.scene = "rest";
    yield* loop();
  }
  function* replay() {
    S.phase = "intro"; S.paw = -1; S.pawDelay = -1; dogs.forEach(resetDog); S.stick = null;
    L.forEach((l, i) => { l.mode = 2; l.delay = (5 - i) * .08; });
    yield* par(go(A, S.W + 200 * S.s, S.v, 1), go(B, S.W + 250 * S.s, S.v, 1), wait(.75));
    yield* intro();
  }
  const run = (g) => { script = g; script.next(); };
  const settle = (pose) => {
    L.forEach((l) => { l.mode = 1; l.p = 1; l.v = 0; l.dirty = true; });
    S.paw = 1; S.pawDelay = -1; bits.forEach((b) => { b.life = 0; b.el.style.opacity = 0; });
    dogs.forEach((d) => { resetDog(d); d.pose = pose; d.cur = { ...POSE[pose] }; d.g = 0; d.dir = -1; });
    A.y = S.pA; B.y = S.pB; A.x = S.home; B.x = S.home + 50 * S.s; S.stick = null; S.sw = 1;
    complete();
  };
  const finish = () => { settle(rest()); S.phase = "play"; root.dataset.scene = "rest"; run(loop()); };

  const stepLetter = (l, dt) => {
    if (l.mode === 2) { if (l.delay > 0) l.delay -= dt; else { l.p = Math.max(0, l.p - dt / .25); l.v = 0; if (!l.p) l.mode = 0; } }
    else if (l.mode === 1) { l.v += (220 * (1 - l.p) - 14 * l.v) * dt; l.p += l.v * dt; }
    l.wv += (-220 * l.w - 14 * l.wv) * dt; l.w += l.wv * dt;
  };
  const update = (dt) => {
    for (const d of dogs) {
      const tg = POSE[d.bowT > 0 ? "bow" : d.pose], k = ease(dt, 12);
      for (const key in tg) d.cur[key] += (tg[key] - d.cur[key]) * k;
      d.g += (d.gait - d.g) * ease(dt, 10); d.ph = (d.ph + dt / .36) % 1;
      if (d.hopT >= 0) { d.hopT += dt / d.hopD; if (d.hopT >= 1) { d.hopT = -1; d.hop = 0; } else d.hop = -d.hopH * 4 * d.hopT * (1 - d.hopT); }
      if (d.bowT > 0) d.bowT -= dt;
      if (d.woof > 0) d.woof -= dt;
    }
    for (const l of L) { stepLetter(l, dt / 2); stepLetter(l, dt / 2); }
    if (S.pawDelay >= 0) { S.pawDelay -= dt; if (S.pawDelay < 0) S.paw = 0; }
    if (S.paw >= 0 && S.paw < 1) { S.paw = Math.min(1, S.paw + dt / .35); if (S.paw === 1) complete(); }
    for (const b of bits) { if (b.life <= 0) continue; b.life -= dt; b.vy += 1100 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; }
    S.sw += ((S.stick ? 0 : 1) - S.sw) * ease(dt, 9);
    S.px += (S.pxT - S.px) * ease(dt, 6);
  };

  const R = (el, a, x, y) => el.setAttribute("transform", `rotate(${a.toFixed(1)} ${x} ${y})`);
  const drawDog = (d) => {
    const c = d.cur, g = d.g, a = TAU * d.ph, t = S.t, j = d.j;
    const kf = d.kick ? Math.sin(t * 9) * 8 : 0, kb = d.kick ? Math.sin(t * 9 + 1.3) * 8 : 0;
    const leg = (name, o, up, low, sw, amp, bend, far, kk) => {
      const sn = Math.sin(a + o), fold = Math.max(0, -Math.cos(a + o)), [x, y] = PIV[name];
      R(j[`${name}u`], up + far + kk + g * (sw + amp * sn), x, y); R(j[`${name}l`], low + g * bend * fold, x, y + 22);
    };
    leg("f1", 0, c.fu, c.fl, -8, 46, 75, 0, kf); leg("f2", TAU * .11, c.fu, c.fl, -8, 46, 75, 6, kf * .6);
    leg("b1", Math.PI, c.bu, c.bl, 8, 44, 60, 0, kb); leg("b2", Math.PI + TAU * .11, c.bu, c.bl, 8, 44, 60, -6, kb * .6);
    const bob = g * 6 * Math.sin(a - .4), gp = g * 4 * Math.sin(a + 1.2), by = c.by + bob, pitch = c.pitch + gp, hr = c.hr - gp * .6;
    j.body.setAttribute("transform", `translate(0 ${by.toFixed(1)}) rotate(${pitch.toFixed(1)} 88 62)`);
    j.head.setAttribute("transform", `translate(0 ${(-bob * .67).toFixed(1)}) rotate(${hr.toFixed(1)} 124 54)`);
    R(j.ear, c.ear + g * (30 + 22 * Math.sin(a + 2)), 133, 30);
    const fast = d.wagFast || d.bowT > 0, wag = fast ? 20 * Math.sin(t * 24) : (10 - g * 3) * Math.sin(t * (6 + g * 11));
    R(j.tail, c.tail * (1 - g) + g * (d.proud ? 55 : 4) + wag, 52, 56);
    let [mx, my] = rot(160, 52, hr, 124, 54); my -= bob * .67; [mx, my] = rot(mx, my, pitch, 88, 62); my += by;
    d.mx = d.x + d.dir * S.s * (mx - 88); d.my = d.y + d.hop + S.s * (my - 121);
    d.el.style.transform = `translate3d(${d.x.toFixed(1)}px,${(d.y + d.hop).toFixed(1)}px,0) scale(${d.dir * S.s},${S.s})`;
  };
  const drawStick = () => {
    const s = S.s, [l, r] = A.mx <= B.mx ? [A, B] : [B, A];
    let dx = r.mx - l.mx, dy = r.my - l.my; const len = Math.hypot(dx, dy) || 1; dx /= len; dy /= len;
    let p = [l.mx - dx * 12 * s, l.my - dy * 12 * s, r.mx + dx * 12 * s, r.my + dy * 12 * s];
    if (S.sw < .999) { const h = S.stick || A, o = [h.mx - 30 * s, h.my + 3 * s, h.mx + 30 * s, h.my - 3 * s]; p = p.map((v, i) => o[i] + (v - o[i]) * S.sw); }
    ["x1", "y1", "x2", "y2"].forEach((k, i) => stickEl.setAttribute(k, p[i].toFixed(1)));
  };
  const render = () => {
    dogs.forEach(drawDog); drawStick();
    for (const l of L) {
      const active = l.mode === 2 || Math.abs(l.p - (l.mode ? 1 : 0)) > .0005 || Math.abs(l.v) > .005 || Math.abs(l.w) > .01 || Math.abs(l.wv) > .05;
      if (!active && !l.dirty) continue;
      l.dirty = active;
      const p = l.p, sc = 1 + (p - 1) * (p < 1 ? .4 : .8), r = (p < 1 ? (p - 1) * 10 : (p - 1) * 21) + l.tilt * Math.min(1, p) + l.w;
      l.el.style.transform = `translateY(${(Math.max(0, 1 - p) * 60).toFixed(2)}%) rotate(${r.toFixed(2)}deg) scale(${sc.toFixed(3)})`;
      l.el.style.opacity = Math.max(0, Math.min(1, p * 4)).toFixed(2);
    }
    pawEl.style.opacity = S.paw < 0 ? 0 : Math.min(1, S.paw * 6);
    pawEl.style.transform = `translate(-50%, ${S.paw < 0 ? -320 : (-(1 - bounce(S.paw)) * 320).toFixed(1)}%)`;
    for (const b of bits) {
      if (b.life <= 0) { if (b.on) { b.on = false; b.el.style.opacity = 0; } continue; }
      b.on = true; b.el.style.opacity = Math.min(1, b.life / .3).toFixed(2);
      b.el.style.transform = `translate3d(${b.x.toFixed(1)}px,${b.y.toFixed(1)}px,0) rotate(${b.r.toFixed(0)}deg)`;
    }
    dogs.forEach((d, i) => {
      woofEls[i].style.opacity = d.woof > 0 ? 1 : 0;
      if (d.woof > 0) woofEls[i].style.transform = `translate3d(${d.x.toFixed(1)}px,${(d.y + d.hop - 108 * S.s).toFixed(1)}px,0)`;
    });
    if (Math.abs(S.px - S.pxDrawn) > .002) { S.pxDrawn = S.px; layers.forEach(([el, k]) => { el.style.transform = `translate3d(${(-S.px * k).toFixed(2)}px,0,0)`; }); }
  };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (!dt) return;
    S.t += dt; script.next(dt); update(dt); render();
  };
  const sync = () => {
    const on = visible && onscreen && !reduced;
    if (on && !raf) { last = 0; raf = requestAnimationFrame(frame); }
    if (!on && raf) { cancelAnimationFrame(raf); raf = 0; }
  };
  const onVis = () => { visible = !document.hidden; sync(); };
  const io = new IntersectionObserver(([e]) => { onscreen = e.isIntersecting; sync(); });
  const onResize = () => {
    const w0 = S.W; measure();
    if (reduced) { settle("sit"); render(); return; }
    if (S.phase === "play") { A.y = S.pA; B.y = S.pB; if (S.W !== w0) finish(); }
  };
  const onClick = (e) => {
    if (reduced) return;
    if (S.phase === "intro") { finish(); return; }
    const dg = e.target.closest("[data-dog]");
    if (dg) { const d = dg.dataset.dog === "dog-a" ? A : B; d.woof = 1; d.bowT = .7; return; }
    if (e.target.closest('[data-rh="word"]')) run(replay());
  };
  const onMove = (e) => { if (e.pointerType === "mouse" && !S.mobile) S.pxT = (e.clientX / S.W - .5) * 2; };
  const wiggle = L.map((l) => (e) => { if (e.pointerType === "mouse" && l.p > .9 && S.phase === "play") l.wv = (Math.random() < .5 ? -1 : 1) * 75; });

  measure();
  if (reduced) { settle("sit"); render(); } else { run(intro()); render(); }
  root.addEventListener("click", onClick);
  root.addEventListener("pointermove", onMove);
  letterEls.forEach((el, i) => el.addEventListener("pointerenter", wiggle[i]));
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVis);
  io.observe(root); onVis();
  document.fonts?.ready.then(() => { if (S.W) { measure(); if (reduced) { settle("sit"); render(); } } });

  return () => {
    S.W = 0; cancelAnimationFrame(raf); raf = 0; io.disconnect();
    root.removeEventListener("click", onClick); root.removeEventListener("pointermove", onMove);
    letterEls.forEach((el, i) => el.removeEventListener("pointerenter", wiggle[i]));
    window.removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", onVis);
  };
}
