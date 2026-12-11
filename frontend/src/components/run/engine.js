// trailing edge of the dogs in run.mp4: [seconds, % of video width]
export const RUN_TRAIL = [
  [3.30, 0], [3.38, 4], [3.50, 10], [3.62, 16], [3.75, 20], [3.88, 26],
  [4.00, 32], [4.12, 37], [4.25, 43], [4.38, 49], [4.50, 54], [4.62, 57],
  [4.75, 61], [4.88, 65], [5.00, 68], [5.12, 70], [5.25, 75], [5.38, 80],
  [5.50, 85], [5.62, 88], [5.75, 94], [5.88, 100],
];
const VW = 1920, VH = 1080, PAW_DELAY = .3, SPEEDS = [1, .5, .25];

const lerpTable = (rows, v, from, to) => {
  if (v <= rows[0][from]) return rows[0][to];
  for (let i = 1; i < rows.length; i++) {
    const a = rows[i - 1], b = rows[i];
    if (v <= b[from]) return a[to] + (b[to] - a[to]) * (v - a[from]) / (b[from] - a[from]);
  }
  return rows[rows.length - 1][to];
};
export const trailTime = (pct) => lerpTable(RUN_TRAIL, pct, 1, 0);
const trailPct = (t) => lerpTable(RUN_TRAIL, t, 0, 1);
const rnd = (a, b) => a + Math.random() * (b - a);

export function createRun(root, { reduced, debug }) {
  const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)];
  const runV = q('[data-rh="run"]'), plays = qa('[data-rh="play"]');
  const letterEls = qa("[data-rh-l]"), pawEl = q('[data-rh="paw"]');
  const L = letterEls.map((el) => ({ el, p: 0, v: 0, w: 0, wv: 0, mode: 0, delay: 0, tilt: rnd(-2.5, 2.5), dirty: true }));
  const bits = qa(".rh-bit").map((el) => ({ el, life: 0, x: 0, y: 0, vx: 0, vy: 0, r: 0, vr: 0 }));
  const dbg = debug && { line: q('[data-rh="dbg-line"]'), txt: q('[data-rh="dbg-txt"]'), ticks: qa('[data-rh="dbg-tick"]'), speed: q('[data-rh="dbg-speed"]') };
  const S = { W: 0, H: 0, s: 1, ox: 0, vw: 1, lx: [], pct: [], times: [], pawT: 9, baseY: 0, phase: "run", next: 0, paw: -1, cur: null, prev: -1, timer: 0, speed: 0 };
  let raf = 0, last = 0, visible = true, onscreen = true;

  const offX = (el) => { let x = 0; while (el && el !== root) { x += el.offsetLeft; el = el.offsetParent; } return x; };
  const offY = (el) => { let y = 0; while (el && el !== root) { y += el.offsetTop; el = el.offsetParent; } return y; };
  const measure = () => {
    S.W = root.clientWidth; S.H = root.clientHeight; S.s = S.W < 768 ? .63 : 1;
    const sc = Math.max(S.W / VW, S.H / VH); S.vw = VW * sc; S.ox = (S.W - S.vw) / 2;
    S.lx = letterEls.map((l) => offX(l) + l.offsetWidth / 2);
    S.pct = S.lx.map((x) => ((x - S.ox) / S.vw) * 100);
    S.times = S.pct.map(trailTime);
    S.pawT = S.times[5] + PAW_DELAY;
    S.baseY = offY(letterEls[0]) + letterEls[0].offsetHeight * .8;
    if (dbg) dbg.ticks.forEach((el, i) => { el.style.left = `${S.lx[i]}px`; el.textContent = `${S.pct[i].toFixed(1)}% → ${S.times[i].toFixed(2)}s`; });
  };

  const complete = () => root.classList.add("is-done");
  const kickUp = (x, y) => {
    let n = 9; const k = .6 + .4 * S.s;
    for (const b of bits) { if (b.life > 0) continue; b.life = .6; b.x = x + rnd(-10, 6); b.y = y - 3; b.vx = -rnd(70, 260) * k; b.vy = -rnd(150, 360) * k; b.r = rnd(0, 360); b.vr = rnd(-500, 500); if (!--n) break; }
  };
  const pop = (i) => { L[i].mode = 1; L[i].v = 0; kickUp(S.lx[i], S.baseY); };

  const stopClip = () => { clearTimeout(S.timer); S.timer = 0; if (S.cur) { S.cur.pause(); S.cur.classList.remove("is-on"); S.cur = null; } };
  const nextClip = (wait) => {
    clearTimeout(S.timer);
    S.timer = setTimeout(() => {
      if (S.phase !== "play") return;
      let i; do { i = Math.floor(Math.random() * plays.length); } while (plays.length > 1 && i === S.prev);
      S.prev = i; const v = plays[i]; S.cur = v; root.dataset.scene = `play-${i + 1}`;
      v.currentTime = 0;
      v.play().then(() => v.classList.add("is-on")).catch(() => { S.cur = null; nextClip(rnd(2, 4) * 1000); });
    }, wait);
  };
  const onClipEnd = (e) => { e.target.classList.remove("is-on"); if (S.cur === e.target) S.cur = null; root.dataset.scene = "rest"; nextClip(rnd(2, 4) * 1000); };
  const toPlay = (wait) => {
    S.phase = "play"; root.dataset.scene = "rest";
    plays.forEach((v) => { if (v.preload !== "auto") { v.preload = "auto"; v.load(); } });
    nextClip(wait);
  };

  const settle = () => {
    L.forEach((l) => { l.mode = 1; l.p = 1; l.v = 0; l.dirty = true; });
    S.next = 6; S.paw = 1; bits.forEach((b) => { b.life = 0; b.el.style.opacity = 0; });
    complete();
  };
  const finish = () => {
    if (runV) { runV.pause(); if (runV.duration) runV.currentTime = runV.duration; }
    settle(); toPlay(800);
  };
  const startRun = () => {
    stopClip(); S.phase = "run"; S.next = 0; S.paw = -1; root.dataset.scene = "run";
    L.forEach((l) => { if (l.mode !== 2) { l.mode = 0; l.p = 0; l.v = 0; l.dirty = true; } });
    runV.currentTime = 0; runV.playbackRate = SPEEDS[S.speed]; runV.muted = true;
    runV.play().catch((err) => { if (dbg) console.warn("run video failed", err?.name, err?.message); if (S.phase === "run") finish(); });
  };
  const replay = () => {
    stopClip(); S.phase = "replay";
    L.forEach((l, i) => { l.mode = 2; l.delay = (5 - i) * .08; });
    S.paw = -1;
    setTimeout(() => { if (S.phase === "replay") startRun(); }, 750);
  };

  const stepLetter = (l, dt) => {
    if (l.mode === 2) { if (l.delay > 0) l.delay -= dt; else { l.p = Math.max(0, l.p - dt / .25); l.v = 0; if (!l.p) l.mode = 0; } }
    else if (l.mode === 1) { l.v += (220 * (1 - l.p) - 14 * l.v) * dt; l.p += l.v * dt; }
    l.wv += (-220 * l.w - 14 * l.wv) * dt; l.w += l.wv * dt;
  };
  const update = (dt) => {
    if (S.phase === "run" && runV) {
      const t = runV.currentTime;
      while (S.next < 6 && t >= S.times[S.next]) pop(S.next++);
      if (S.paw < 0 && S.next === 6 && t >= S.pawT) S.paw = 0;
    }
    for (const l of L) { stepLetter(l, dt / 2); stepLetter(l, dt / 2); }
    if (S.paw >= 0 && S.paw < 1) { S.paw = Math.min(1, S.paw + dt / .35); if (S.paw === 1) complete(); }
    for (const b of bits) { if (b.life <= 0) continue; b.life -= dt; b.vy += 1100 * dt; b.x += b.vx * dt; b.y += b.vy * dt; b.r += b.vr * dt; }
  };
  const bounce = (u) => { const n = 7.5625, d = 2.75; if (u < 1 / d) return n * u * u; if (u < 2 / d) { u -= 1.5 / d; return n * u * u + .75; } if (u < 2.5 / d) { u -= 2.25 / d; return n * u * u + .9375; } u -= 2.625 / d; return n * u * u + .984375; };
  const render = () => {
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
    if (dbg && runV) {
      const t = runV.currentTime, pc = trailPct(t), x = S.ox + S.vw * pc / 100;
      dbg.line.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      dbg.line.style.opacity = t >= RUN_TRAIL[0][0] && t <= RUN_TRAIL[RUN_TRAIL.length - 1][0] ? 1 : .25;
      dbg.txt.textContent = `run ${t.toFixed(2)}s · trail ${pc.toFixed(1)}% · popped ${Math.min(S.next, 6)}/6 · dot @${S.pawT.toFixed(2)}s · phase ${S.phase}${S.cur ? ` (${root.dataset.scene})` : ""} · video ${Math.round(S.vw)}px, offset ${Math.round(S.ox)}px`;
    }
  };

  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (dt) { update(dt); render(); }
  };
  const media = () => [runV, ...plays].filter(Boolean);
  const sync = () => {
    const on = visible && onscreen && !reduced;
    if (on && !raf) {
      last = 0; raf = requestAnimationFrame(frame);
      if (S.phase === "run" && runV.paused && !runV.ended) runV.play().catch(finish);
      if (S.phase === "play") { if (S.cur) S.cur.play().catch(() => {}); else if (!S.timer) nextClip(rnd(2, 4) * 1000); }
    }
    if (!on && raf) { cancelAnimationFrame(raf); raf = 0; media().forEach((v) => v.pause()); clearTimeout(S.timer); S.timer = 0; }
  };
  const onVis = () => { visible = !document.hidden; sync(); };
  const io = new IntersectionObserver(([e]) => { onscreen = e.isIntersecting; sync(); });
  const onResize = () => { measure(); if (S.phase === "run" && runV) { while (S.next < 6 && runV.currentTime >= S.times[S.next]) pop(S.next++); } };
  const onClick = (e) => {
    if (reduced) return;
    if (dbg && e.target.closest('[data-rh="dbg-speed"]')) {
      S.speed = (S.speed + 1) % SPEEDS.length; runV.playbackRate = SPEEDS[S.speed]; dbg.speed.textContent = `speed ${SPEEDS[S.speed]}×`; return;
    }
    if (e.target.closest(".rh-copy a, .rh-copy button, .rh-cue, .rh-emergent")) return;
    if (S.phase === "run") { finish(); return; }
    if (S.phase === "play" && e.target.closest('[data-rh="word"]')) replay();
  };
  const onRunEnd = () => { if (S.phase !== "run") return; while (S.next < 6) pop(S.next++); if (S.paw < 0) S.paw = 0; toPlay(800); };
  const wiggle = L.map((l) => (e) => { if (e.pointerType === "mouse" && l.p > .9 && S.phase === "play") l.wv = (Math.random() < .5 ? -1 : 1) * 75; });

  measure();
  if (reduced || !runV) { settle(); render(); } else { render(); startRun(); }
  runV?.addEventListener("ended", onRunEnd);
  runV?.addEventListener("error", finish);
  plays.forEach((v) => v.addEventListener("ended", onClipEnd));
  root.addEventListener("click", onClick);
  letterEls.forEach((el, i) => el.addEventListener("pointerenter", wiggle[i]));
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVis);
  io.observe(root); onVis();
  document.fonts?.ready.then(() => { if (S.W) { measure(); if (reduced) { settle(); render(); } } });

  return () => {
    S.W = 0; S.phase = "gone"; cancelAnimationFrame(raf); raf = 0; io.disconnect(); clearTimeout(S.timer);
    media().forEach((v) => v.pause());
    runV?.removeEventListener("ended", onRunEnd); runV?.removeEventListener("error", finish);
    plays.forEach((v) => v.removeEventListener("ended", onClipEnd));
    root.removeEventListener("click", onClick);
    letterEls.forEach((el, i) => el.removeEventListener("pointerenter", wiggle[i]));
    window.removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", onVis);
  };
}
