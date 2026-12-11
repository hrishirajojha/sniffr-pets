// trailing edge of the dogs in run.mp4: [seconds, % of video width]
export const RUN_TRAIL = [
  [3.30, 0], [3.38, 4], [3.50, 10], [3.62, 16], [3.75, 20], [3.88, 26],
  [4.00, 32], [4.12, 37], [4.25, 43], [4.38, 49], [4.50, 54], [4.62, 57],
  [4.75, 61], [4.88, 65], [5.00, 68], [5.12, 70], [5.25, 75], [5.38, 80],
  [5.50, 85], [5.62, 88], [5.75, 94], [5.88, 100],
];
const VW = 1920, VH = 1080, TAIL_Y = .52, PAW_DELAY = .3, HOLD = 3, SPEEDS = [1, .5, .25];
const FUR = ["#D9A35F", "#F3E3C3"];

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
const clamp = (v) => Math.max(0, Math.min(1, v));
const eo = (u) => 1 - (1 - u) ** 3;
const eio = (u) => (u < .5 ? 4 * u * u * u : 1 - (-2 * u + 2) ** 3 / 2);

export function createRun(root, { reduced, debug }) {
  const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)];
  const runV = q('[data-rh="run"]'), plays = qa('[data-rh="play"]'), h1 = q(".rh-h1");
  const letterEls = qa("[data-rh-l]"), pawEl = q('[data-rh="paw"]'), heartEl = q('[data-rh="heart"]');
  const L = letterEls.map((el) => ({ el, pop: -1, out: -1, wag: 9, hop: 9, wig: 9 }));
  const wisps = qa(".rh-wisp").map((el) => ({ el, life: 0, x: 0, y: 0, vx: 0, vy: 0, a: 0 }));
  const dbg = debug && { line: q('[data-rh="dbg-line"]'), txt: q('[data-rh="dbg-txt"]'), ticks: qa('[data-rh="dbg-tick"]'), speed: q('[data-rh="dbg-speed"]') };
  const S = { W: 0, H: 0, ox: 0, vw: 1, wy: 0, lx: [], pct: [], times: [], pawT: 9, phase: "run", next: 0, paw: -1, holdT: -1, cur: null, prev: -1, timer: 0, speed: 0 };
  let raf = 0, last = 0, visible = true, onscreen = true;

  const offX = (el) => { let x = 0; while (el && el !== root) { x += el.offsetLeft; el = el.offsetParent; } return x; };
  const measure = () => {
    S.W = root.clientWidth; S.H = root.clientHeight;
    const sc = Math.max(S.W / VW, S.H / VH); S.vw = VW * sc; S.ox = (S.W - S.vw) / 2;
    S.wy = (S.H - VH * sc) / 2 + TAIL_Y * VH * sc;
    root.style.setProperty("--wy", `${S.wy.toFixed(1)}px`);
    root.style.setProperty("--wh", `${h1.offsetHeight}px`);
    S.lx = letterEls.map((l) => offX(l) + l.offsetWidth / 2);
    S.pct = S.lx.map((x) => ((x - S.ox) / S.vw) * 100);
    S.times = S.pct.map(trailTime);
    S.pawT = S.times[5] + PAW_DELAY;
    if (dbg) dbg.ticks.forEach((el, i) => { el.style.left = `${S.lx[i]}px`; el.textContent = `${S.pct[i].toFixed(1)}% → ${S.times[i].toFixed(2)}s`; });
  };

  const ready = () => root.classList.add("is-done");
  const furPuff = (x, y) => {
    let n = 4 + Math.round(Math.random());
    for (const w of wisps) {
      if (w.life > 0) continue;
      w.life = .7; w.a = rnd(.3, .5); w.x = x + rnd(-14, 14); w.y = y + rnd(-18, 10); w.vx = -rnd(25, 70); w.vy = rnd(12, 40);
      w.el.style.background = FUR[n % 2];
      if (!--n) break;
    }
  };
  const pop = (i) => { L[i].pop = 0; L[i].out = -1; furPuff(S.lx[i], S.wy); };
  const landPaw = () => {
    S.paw = 0;
    heartEl.classList.remove("is-up"); void heartEl.offsetWidth; heartEl.classList.add("is-up");
    L.forEach((l, i) => { l.wag = -(.75 + i * .06); });
  };

  const stopClip = () => { clearTimeout(S.timer); S.timer = 0; if (S.cur) { S.cur.pause(); S.cur.classList.remove("is-on"); S.cur = null; } };
  const nextClip = (wait) => {
    clearTimeout(S.timer);
    S.timer = setTimeout(() => {
      if (S.phase !== "play") return;
      let i; do { i = Math.floor(Math.random() * plays.length); } while (plays.length > 1 && i === S.prev);
      S.prev = i; const v = plays[i]; S.cur = v; root.dataset.scene = `play-${i + 1}`;
      v.muted = true; v.currentTime = 0;
      v.play().then(() => { v.classList.add("is-on"); L[5].hop = 0; }).catch(() => { S.cur = null; nextClip(rnd(4, 6) * 1000); });
    }, wait);
  };
  const onClipEnd = (e) => { e.target.classList.remove("is-on"); if (S.cur === e.target) S.cur = null; root.dataset.scene = "rest"; nextClip(rnd(4, 6) * 1000); };
  const toPlay = (wait) => {
    S.phase = "play"; root.dataset.scene = "rest"; ready();
    plays.forEach((v) => { if (v.preload !== "auto") { v.preload = "auto"; v.load(); } });
    nextClip(wait);
  };
  const toHold = () => { S.phase = "hold"; S.holdT = HOLD; root.dataset.scene = "hold"; };

  const settle = () => {
    L.forEach((l) => { l.pop = 1; l.out = -1; });
    S.next = 6; wisps.forEach((w) => { w.life = 0; w.el.style.opacity = 0; });
  };
  const finish = () => {
    if (runV) { runV.pause(); if (runV.duration) runV.currentTime = runV.duration; }
    settle(); if (S.paw < 0) landPaw(); toPlay(4000);
  };
  const startRun = () => {
    stopClip(); S.phase = "run"; S.next = 0; S.paw = -1; root.dataset.scene = "run";
    L.forEach((l) => { if (l.out < 0) l.pop = -1; });
    runV.currentTime = 0; runV.playbackRate = SPEEDS[S.speed]; runV.muted = true;
    runV.play().catch(() => { if (S.phase === "run") finish(); });
  };
  const replay = () => {
    stopClip(); S.phase = "replay"; S.paw = -1;
    L.forEach((l, i) => { l.out = -(5 - i) * .06; });
    setTimeout(() => { if (S.phase === "replay") startRun(); }, 700);
  };

  const update = (dt) => {
    if (S.phase === "run" && runV) {
      const t = runV.currentTime;
      while (S.next < 6 && t >= S.times[S.next]) pop(S.next++);
      if (S.paw < 0 && S.next === 6 && t >= S.pawT) landPaw();
    }
    if (S.phase === "hold") { S.holdT -= dt; if (S.holdT <= 0) toPlay(1500); }
    for (const l of L) {
      if (l.pop >= 0 && l.pop < 1) l.pop = Math.min(1, l.pop + dt / .45);
      if (l.out > -1) { l.out += dt / .25; if (l.out >= 1) { l.out = -1; l.pop = -1; } }
      l.wag += dt; l.hop += dt; l.wig += dt;
    }
    if (S.paw >= 0 && S.paw < 1) S.paw = Math.min(1, S.paw + dt / .35);
    for (const w of wisps) { if (w.life <= 0) continue; w.life -= dt; w.x += w.vx * dt; w.y += w.vy * dt; w.vx *= 1 - dt; }
  };
  const render = () => {
    L.forEach((l) => {
      let op = 0, s = .85, y = 12, r = 0;
      if (l.pop >= 0) {
        const u = l.pop;
        s = u < .55 ? .85 + .19 * eo(u / .55) : 1.04 - .04 * eio((u - .55) / .45);
        y = 12 * (1 - eo(u)); op = clamp(u / .45);
      }
      if (l.out >= 0) { op *= 1 - l.out; y += 10 * l.out; }
      if (l.wag >= 0 && l.wag < .36) y -= 8 * Math.sin(Math.PI * l.wag / .36);
      if (l.hop >= 0 && l.hop < .3) y -= 4 * Math.sin(Math.PI * l.hop / .3);
      if (l.wig >= 0 && l.wig < .5) r = 4 * Math.sin(4 * Math.PI * l.wig / .5);
      l.el.style.transform = `translate3d(0,${y.toFixed(2)}px,0) rotate(${r.toFixed(2)}deg) scale(${s.toFixed(3)})`;
      l.el.style.opacity = op.toFixed(3);
    });
    if (S.paw < 0) { pawEl.style.opacity = 0; } else {
      const u = S.paw, s = u < .4 ? 1.2 - .3 * eo(u / .4) : .9 + .1 * eo((u - .4) / .6);
      pawEl.style.opacity = clamp(u * 5).toFixed(2);
      pawEl.style.transform = `translate(-50%, 0) scale(${s.toFixed(3)})`;
    }
    for (const w of wisps) {
      if (w.life <= 0) { if (w.on) { w.on = false; w.el.style.opacity = 0; } continue; }
      w.on = true; w.el.style.opacity = (w.a * clamp(w.life / .7) * Math.min(1, (.7 - w.life) * 12 + .2)).toFixed(3);
      w.el.style.transform = `translate3d(${w.x.toFixed(1)}px,${w.y.toFixed(1)}px,0)`;
    }
    if (dbg && runV) {
      const t = runV.currentTime, pc = trailPct(t), x = S.ox + S.vw * pc / 100;
      dbg.line.style.transform = `translate3d(${x.toFixed(1)}px,0,0)`;
      dbg.line.style.opacity = t >= RUN_TRAIL[0][0] && t <= RUN_TRAIL[RUN_TRAIL.length - 1][0] ? 1 : .25;
      dbg.txt.textContent = `run ${t.toFixed(2)}s · trail ${pc.toFixed(1)}% · popped ${Math.min(S.next, 6)}/6 · dot @${S.pawT.toFixed(2)}s · phase ${S.phase}${S.phase === "hold" ? ` ${S.holdT.toFixed(1)}s` : ""}${S.cur ? ` (${root.dataset.scene})` : ""} · word y ${Math.round(S.wy)}px (52% of video) · video ${Math.round(S.vw)}px, offset ${Math.round(S.ox)}px`;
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
      if (S.phase === "run" && runV.paused && !runV.ended) runV.play().catch(() => { if (S.phase === "run") finish(); });
      if (S.phase === "play") { if (S.cur) S.cur.play().catch(() => {}); else if (!S.timer) nextClip(rnd(4, 6) * 1000); }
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
    if (e.target.closest(".rh-bones, .rh-tags, .rh-cue, .rh-emergent")) return;
    if (S.phase === "run") { finish(); return; }
    if (S.phase === "play" && e.target.closest('[data-rh="word"]')) replay();
  };
  const onRunEnd = () => { if (S.phase !== "run") return; while (S.next < 6) pop(S.next++); if (S.paw < 0) landPaw(); toHold(); };
  const onHover = (e) => { if (e.pointerType !== "mouse" || S.next < 6 || S.phase === "run") return; [3, 4].forEach((i) => { if (L[i].wig >= .5) L[i].wig = 0; }); };
  const word = q('[data-rh="word"]');

  measure();
  if (reduced || !runV) { settle(); S.paw = 1; ready(); render(); } else { render(); startRun(); }
  runV?.addEventListener("ended", onRunEnd);
  plays.forEach((v) => v.addEventListener("ended", onClipEnd));
  root.addEventListener("click", onClick);
  word.addEventListener("pointerenter", onHover);
  window.addEventListener("resize", onResize);
  document.addEventListener("visibilitychange", onVis);
  io.observe(root); onVis();
  document.fonts?.ready.then(() => { if (S.W) { measure(); if (reduced) render(); } });

  return () => {
    S.W = 0; S.phase = "gone"; cancelAnimationFrame(raf); raf = 0; io.disconnect(); clearTimeout(S.timer);
    media().forEach((v) => v.pause());
    runV?.removeEventListener("ended", onRunEnd);
    plays.forEach((v) => v.removeEventListener("ended", onClipEnd));
    root.removeEventListener("click", onClick); word.removeEventListener("pointerenter", onHover);
    window.removeEventListener("resize", onResize); document.removeEventListener("visibilitychange", onVis);
  };
}
