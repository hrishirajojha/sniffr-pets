// homepage hero: pets-run plays once and "sniffr" pops up behind the bunny, then four loops crossfade forever
const A = "https://customer-assets-lxgj4vgw.emergentagent.net/job_sniffr-pets--71uf70ts/artifacts/";
export const CLIPS = {
  run: `${A}c7cc5db397c6d934_pets-run.mp4`,
  "play-1": `${A}1a99855d4634423e_pets-play-1.mp4`,
  "play-2": `${A}9443fd70d8c47eb0_pets-play-2.mp4`,
  "play-3": `${A}f925c63e8d5b691e_pets-play-3.mp4`,
  "play-4": `${A}365db0cd372e2103_pets-play-4.mp4`,
};
// 9:16 versions for portrait phones go here later, e.g. { run: ".../pets-run-vertical.mp4", "play-2": "..." }
export const VERTICAL = {};
export const clipSrc = (name) => (window.innerHeight > window.innerWidth && VERTICAL[name]) || CLIPS[name];

const VW = 1920, VH = 1080, WORD = [576, 1344], WORD_Y = 835, ORDER = ["play-2", "play-3", "play-4", "play-1"];
// when each letter pops, in seconds of pets-run.mp4 (the bunny has just passed it)
export const TIMES = [2.06, 2.17, 2.24, 2.30, 2.37, 2.46];
const POP = .25, FADE = .12, HOLD = .5, X_RUN = .4, X_LOOP = .6;
const clamp = (v) => Math.max(0, Math.min(1, v));

export const INTRO_SEEN = "sniffr_intro_seen";

export function createRun(root, { reduced, onReady }) {
  const q = (s) => root.querySelector(s), qa = (s) => [...root.querySelectorAll(s)];
  const runV = q('[data-rh="run"]'), loops = qa('[data-rh="loop"]'), h1 = q(".rh-h1"), word = q('[data-rh="word"]');
  const L = qa("[data-rh-l]").map((el) => ({ el, pop: -1 })), pawEl = q('[data-rh="paw"]');
  const S = { W: 0, phase: "run", next: 0, readyT: -1, cur: null, idx: -1, fading: false, natural: 0 };
  let raf = 0, last = 0, visible = true, onscreen = true;

  // video pixels -> screen pixels, the same maths as object-fit: cover
  const measure = () => {
    S.W = root.clientWidth; const H = root.clientHeight, portrait = H > S.W;
    root.dataset.layout = portrait ? "portrait" : "trail";
    const ctas = q(".rh-ctas"), ch = ctas ? ctas.offsetHeight : 0;
    let wy;
    if (portrait) { h1.style.fontSize = ""; wy = H / 3; }
    else {
      const sc = Math.max(S.W / VW, H / VH), oy = (H - VH * sc) / 2; // the word is centred on x 960, the video's own centre
      if (!S.natural) { h1.style.fontSize = "100px"; S.natural = word.offsetWidth; }
      h1.style.fontSize = `${(100 * (WORD[1] - WORD[0]) * sc / S.natural).toFixed(2)}px`;
      wy = oy + WORD_Y * sc;
    }
    const wh = h1.offsetHeight;
    // lifted only as far as needed for the two stickers to fit underneath
    wy = Math.max(wh / 2 + 60, Math.min(wy, H - 28 - ch - 14 - wh / 2));
    root.style.setProperty("--wy", `${wy.toFixed(1)}px`);
    root.style.setProperty("--wh", `${wh}px`);
  };

  const ready = () => {
    S.readyT = -1;
    if (root.classList.contains("is-done")) return;
    root.classList.add("is-done");
    try { sessionStorage.setItem(INTRO_SEEN, "1"); } catch { /* private mode */ }
    onReady?.();
  };
  const settle = () => { L.forEach((l) => { l.pop = 1; }); S.next = 6; };

  // two stacked loop videos: the next one fades in on top of the current one, then they swap roles
  const other = () => loops.find((v) => v !== S.cur) || loops[0];
  const arm = (v, i) => { const src = clipSrc(ORDER[i % ORDER.length]); if (v.dataset.clip !== src) { v.dataset.clip = src; v.src = src; v.preload = "auto"; v.load(); } };
  const cross = (secs) => {
    if (S.fading) return;
    const from = S.cur || runV, to = S.cur ? other() : loops[0];
    S.idx += 1; arm(to, S.idx); S.fading = true; to.muted = true;
    try { to.currentTime = 0; } catch { /* not loaded yet */ }
    const go = () => {
      to.style.transition = `opacity ${secs}s linear`; to.style.zIndex = 2; to.classList.add("is-on");
      root.dataset.scene = ORDER[S.idx % ORDER.length]; S.cur = to;
      setTimeout(() => {
        if (S.phase === "gone") return;
        if (from) { from.style.transition = "none"; from.classList.remove("is-on"); from.style.zIndex = 1; from.pause(); }
        to.style.zIndex = 1; S.fading = false;
        if (from && from !== runV) arm(from, S.idx + 1);
        else arm(other(), S.idx + 1);
      }, secs * 1000 + 60);
    };
    to.play().then(go).catch(() => { S.fading = false; S.idx -= 1; });
  };
  const toLoops = (secs) => { S.phase = "play"; ready(); cross(secs); };
  const finish = () => { settle(); toLoops(X_RUN); };
  const startRun = () => {
    S.phase = "run"; S.next = 0; root.dataset.scene = "run"; L.forEach((l) => { l.pop = -1; });
    if (S.cur) { S.cur.pause(); S.cur.classList.remove("is-on"); S.cur = null; }
    S.idx = -1; S.fading = false; runV.style.transition = "none"; runV.classList.add("is-on");
    runV.currentTime = 0; runV.muted = true; arm(loops[0], 0);
    runV.play().catch(() => { if (S.phase === "run") finish(); });
  };

  const update = (dt) => {
    if (S.phase === "run") {
      const t = runV.currentTime;
      while (S.next < 6 && t >= TIMES[S.next]) L[S.next++].pop = 0;
      if (S.next === 6 && S.readyT < 0 && !root.classList.contains("is-done")) S.readyT = HOLD;
      if (runV.duration && runV.duration - t <= X_RUN) { settle(); toLoops(X_RUN); }
    } else if (S.phase === "play" && S.cur && !S.fading && S.cur.duration && S.cur.duration - S.cur.currentTime <= X_LOOP) cross(X_LOOP);
    if (S.readyT > 0) { S.readyT -= dt; if (S.readyT <= 0) ready(); }
    for (const l of L) if (l.pop >= 0 && l.pop < 1) l.pop = Math.min(1, l.pop + dt / POP);
  };
  const render = () => {
    L.forEach((l) => {
      const u = l.pop, s = u < 0 ? .55 : u < .6 ? .55 + .53 * (u / .6) : 1.08 - .08 * ((u - .6) / .4);
      l.el.style.transform = `scale(${s.toFixed(3)})`;
      l.el.style.opacity = u < 0 ? 0 : clamp(u * POP / FADE).toFixed(2);
    });
    pawEl.style.opacity = L[2].el.style.opacity;
  };
  const frame = (now) => {
    raf = requestAnimationFrame(frame);
    const dt = last ? Math.min(.05, (now - last) / 1000) : 0; last = now;
    if (dt) { update(dt); render(); }
  };

  const sync = () => {
    const on = visible && onscreen && !reduced;
    if (on && !raf) {
      last = 0; raf = requestAnimationFrame(frame);
      if (S.phase === "run" && runV.paused && !runV.ended) runV.play().catch(() => { if (S.phase === "run") finish(); });
      if (S.phase === "play") { if (S.cur) S.cur.play().catch(() => {}); else cross(X_LOOP); }
    }
    if (!on && raf) { cancelAnimationFrame(raf); raf = 0; [runV, ...loops].forEach((v) => v && v.pause()); }
  };
  const onVis = () => { visible = !document.hidden; sync(); };
  const io = new IntersectionObserver(([e]) => { onscreen = e.isIntersecting; sync(); });
  const onClick = (e) => {
    if (reduced || e.target.closest(".rh-ctas, .rh-nav, .rh-cue, .rh-emergent")) return;
    if (S.phase === "run") finish();
    else if (S.phase === "play" && !S.fading && e.target.closest('[data-rh="word"]')) startRun();
  };
  const onRunEnd = () => { if (S.phase === "run") finish(); };

  measure();
  let seen = false;
  try { seen = sessionStorage.getItem(INTRO_SEEN) === "1"; } catch { /* private mode */ }
  if (reduced || !runV) { root.classList.add("is-instant"); settle(); ready(); render(); }
  else if (seen) { root.classList.add("is-instant"); settle(); runV.classList.remove("is-on"); S.phase = "play"; ready(); render(); }
  else { render(); startRun(); }
  runV?.addEventListener("ended", onRunEnd);
  root.addEventListener("click", onClick);
  window.addEventListener("resize", measure);
  document.addEventListener("visibilitychange", onVis);
  io.observe(root); onVis();
  document.fonts?.ready.then(() => { if (S.W) { S.natural = 0; measure(); } });

  return () => {
    S.W = 0; S.phase = "gone"; cancelAnimationFrame(raf); raf = 0; io.disconnect();
    [runV, ...loops].forEach((v) => v && v.pause());
    runV?.removeEventListener("ended", onRunEnd);
    root.removeEventListener("click", onClick);
    window.removeEventListener("resize", measure); document.removeEventListener("visibilitychange", onVis);
  };
}
