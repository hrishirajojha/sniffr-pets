import { useEffect, useRef } from "react";

const N = 16;
const TRAIL_MS = 20000;
const INTERACTIVE = "a,button,input,textarea,select,[role=button],nav,header";

// verlet rope from a top anchor to the hanging pet; the pet chases the cursor pet
export const usePlay = ({ hero, canvas, cursor, hang, parts, boop, mode, lens, setIdle, reduced }) => {
  const st = useRef(null);
  useEffect(() => {
    if (reduced) return undefined;
    const el = hero.current, cv = canvas.current, g = cv.getContext("2d");
    const touch = window.matchMedia("(pointer: coarse)").matches;
    const dpr = Math.min(window.devicePixelRatio || 1, touch ? 1.5 : 2);
    let W = 0, H = 0;
    const size = () => { W = el.clientWidth; H = el.clientHeight; cv.width = W * dpr; cv.height = H * dpr; cv.style.width = `${W}px`; cv.style.height = `${H}px`; };
    size();
    const s = st.current = {
      tx: W * 0.62, ty: H * 0.62, px: W * 0.62, py: H * 0.62, face: 1, over: false, last: performance.now(),
      pts: Array.from({ length: N }, (_, i) => ({ x: W / 2, y: (i / (N - 1)) * H * 0.4, ox: W / 2, oy: (i / (N - 1)) * H * 0.4 })),
      ax: W / 2, trail: [], prints: [], fade: 1, pounce: 0, hop: 0, dart: null, lastPrint: null, lastTrail: 0,
    };
    const ro = new ResizeObserver(size); ro.observe(el);

    const local = (e) => { const r = el.getBoundingClientRect(); return [e.clientX - r.left, e.clientY - r.top]; };
    const move = (e) => {
      if (touch && e.pointerType !== "mouse" && !e.buttons) return;
      [s.tx, s.ty] = local(e); s.last = performance.now(); s.over = !!e.target.closest?.(INTERACTIVE);
    };
    const down = (e) => {
      if (e.target.closest?.(INTERACTIVE)) return;
      [s.tx, s.ty] = local(e); s.last = performance.now();
      const end = s.pts[N - 1];
      if (!touch || Math.hypot(end.x - s.px, end.y - s.py) < 170) s.pounce = performance.now();
    };
    const key = (e) => {
      if (e.target.closest?.("input,textarea")) return;
      if (e.key === "Delete" || e.key === "Backspace") { s.clearAt = performance.now(); e.preventDefault(); }
    };
    el.addEventListener("pointermove", move); el.addEventListener("pointerdown", down); window.addEventListener("keydown", key);

    let raf = 0, running = false;
    const frame = (now) => {
      raf = requestAnimationFrame(frame);
      const m = mode.current, idle = now - s.last > 8000;
      setIdle(idle);
      // cursor pet: lags behind the pointer, faces where it runs, darts away after a pounce
      const tx = s.dart && now < s.dart.until ? s.dart.x : s.tx, ty = s.dart && now < s.dart.until ? s.dart.y : s.ty;
      const vx = (tx - s.px) * (touch ? 0.08 : 0.16), vy = (ty - s.py) * (touch ? 0.08 : 0.16);
      s.px += vx; s.py += vy;
      if (Math.abs(vx) > 0.4) s.face = vx > 0 ? 1 : -1;
      const speed = Math.hypot(vx, vy), hop = now - s.hop < 450 ? Math.sin(((now - s.hop) / 450) * Math.PI) * 26 : 0;
      const bounce = speed > 1 ? Math.abs(Math.sin(now / 70)) * Math.min(6, speed) : 0;
      const sit = idle && m !== "sniff";
      if (cursor.current) {
        cursor.current.style.opacity = s.over || m === "sniff" ? "0" : "1";
        cursor.current.style.transform = `translate(${s.px - 22}px, ${s.py - 18 - bounce - hop}px) scaleX(${s.face}) rotate(${sit ? -8 : Math.max(-12, Math.min(12, vy * 2))}deg) scaleY(${sit ? 0.88 : 1})`;
      }
      if (lens.current) lens.current(s.px, s.py, m === "sniff");
      // rope: anchor drifts above the cursor pet; length follows its height
      s.ax += (s.px - s.ax) * 0.02;
      const pouncing = now - s.pounce < 520;
      const L = pouncing ? Math.max(80, s.py - 10) : Math.max(90, Math.min(H * 0.62, s.py - 120));
      const seg = L / (N - 1);
      s.pts.forEach((p, i) => {
        if (i === 0) { p.x = s.ax; p.y = -6; return; }
        const nx = p.x + (p.x - p.ox) * 0.985, ny = p.y + (p.y - p.oy) * 0.985 + 0.35;
        p.ox = p.x; p.oy = p.y; p.x = nx; p.y = ny;
      });
      const end = s.pts[N - 1];
      end.x += (s.px - end.x) * (pouncing ? 0.14 : 0.012);
      if (pouncing) end.y += (s.py - 30 - end.y) * 0.2;
      for (let k = 0; k < 8; k++) for (let i = 1; i < N; i++) {
        const a = s.pts[i - 1], b = s.pts[i], dx = b.x - a.x, dy = b.y - a.y, d = Math.hypot(dx, dy) || 1, f = (d - seg) / d;
        if (i > 1) { a.x += dx * f * 0.5; a.y += dy * f * 0.5; b.x -= dx * f * 0.5; b.y -= dy * f * 0.5; } else { b.x -= dx * f; b.y -= dy * f; }
      }
      const prev = s.pts[N - 2], ang = Math.atan2(end.x - prev.x, end.y - prev.y) * -57.3;
      const near = Math.hypot(end.x - s.px, end.y + 60 - s.py) < 150;
      if (pouncing && Math.hypot(end.x - s.px, end.y + 70 - s.py) < 90 && !s.booped) {
        s.booped = true; s.hop = now; s.dart = { x: s.px + (s.px > W / 2 ? -1 : 1) * 160, y: Math.min(H - 60, s.py + 40), until: now + 700 };
        if (boop.current) { boop.current.style.transform = `translate(${s.px - 30}px, ${s.py - 70}px)`; boop.current.classList.remove("boop-pop"); void boop.current.offsetWidth; boop.current.classList.add("boop-pop"); }
      }
      if (!pouncing) s.booped = false;
      if (pouncing && now - s.pounce < 20) s.hop = now;
      if (hang.current) hang.current.style.transform = `translate(${end.x}px, ${end.y}px) rotate(${ang}deg)`;
      const p = parts.current;
      if (p.tail) p.tail.style.transform = `rotate(${idle ? 40 : Math.sin(now / 260) * 18}deg)`;
      if (p.head) p.head.style.transform = `rotate(${idle ? -14 : Math.max(-16, Math.min(16, (s.px - end.x) / 12))}deg) scale(${idle ? 1.06 : 1})`;
      if (p.paw) p.paw.style.transform = `rotate(${near || pouncing ? Math.atan2(s.py - end.y, s.px - end.x) * 57.3 - ang : 90}deg) scaleX(${near || pouncing ? 1 : 0.4})`;
      if (p.yawn) p.yawn.style.opacity = idle ? "1" : "0";
      // trails: yarn loops (cat) or paw prints (dog), fading after 20s, Del clears quickly
      if (m === "cat" && now - s.lastTrail > 60 && Math.hypot(end.x - (s.trail.at(-1)?.x ?? 0), end.y - (s.trail.at(-1)?.y ?? 0)) > 6) {
        const t = now / 180; s.trail.push({ x: end.x + Math.cos(t) * 14, y: end.y + 40 + Math.sin(t) * 14, t: now }); s.lastTrail = now;
      }
      if (m === "dog" && (!s.lastPrint || Math.hypot(end.x - s.lastPrint.x, end.y - s.lastPrint.y) > 34)) {
        s.lastPrint = { x: end.x, y: end.y + 60 }; s.prints.push({ ...s.lastPrint, a: Math.atan2(end.y - prev.y, end.x - prev.x), side: s.prints.length % 2, t: now });
      }
      const clearK = s.clearAt ? Math.max(0, 1 - (now - s.clearAt) / 350) : 1;
      if (s.clearAt && clearK === 0) { s.trail = []; s.prints = []; s.clearAt = 0; }
      s.trail = s.trail.filter((q) => now - q.t < TRAIL_MS); s.prints = s.prints.filter((q) => now - q.t < TRAIL_MS);
      g.setTransform(dpr, 0, 0, dpr, 0, 0); g.clearRect(0, 0, W, H);
      g.lineCap = "round"; g.lineJoin = "round";
      for (let i = 1; i < s.trail.length; i++) {
        const q = s.trail[i], o = s.trail[i - 1];
        g.strokeStyle = `rgba(255,120,104,${0.75 * (1 - (now - q.t) / TRAIL_MS) * clearK})`; g.lineWidth = 1.6;
        g.beginPath(); g.moveTo(o.x, o.y); g.quadraticCurveTo((o.x + q.x) / 2 + 8, (o.y + q.y) / 2 - 8, q.x, q.y); g.stroke();
      }
      s.prints.forEach((q) => {
        g.save(); g.translate(q.x + (q.side ? 8 : -8), q.y); g.rotate(q.a + Math.PI / 2);
        g.fillStyle = `rgba(255,243,232,${0.55 * (1 - (now - q.t) / TRAIL_MS) * clearK})`;
        g.beginPath(); g.ellipse(0, 3, 5, 4, 0, 0, 7); g.fill();
        [[-5, -3], [-2, -6], [2, -6], [5, -3]].forEach(([x, y]) => { g.beginPath(); g.arc(x, y, 1.7, 0, 7); g.fill(); });
        g.restore();
      });
      g.strokeStyle = m === "dog" ? "#6B3E26" : "#E23B2E"; g.lineWidth = m === "dog" ? 4 : 2.2;
      g.beginPath(); g.moveTo(s.pts[0].x, s.pts[0].y);
      for (let i = 1; i < N - 1; i++) { const a = s.pts[i], b = s.pts[i + 1]; g.quadraticCurveTo(a.x, a.y, (a.x + b.x) / 2, (a.y + b.y) / 2); }
      g.lineTo(end.x, end.y); g.stroke();
    };
    const start = () => { if (!running && !document.hidden && visible) { running = true; s.last = performance.now(); raf = requestAnimationFrame(frame); } };
    const halt = () => { running = false; cancelAnimationFrame(raf); };
    let visible = true;
    const io = new IntersectionObserver(([e]) => { visible = e.isIntersecting; visible ? start() : halt(); });
    io.observe(el);
    const vis = () => (document.hidden ? halt() : start());
    document.addEventListener("visibilitychange", vis);
    start();
    return () => {
      halt(); io.disconnect(); ro.disconnect(); document.removeEventListener("visibilitychange", vis);
      el.removeEventListener("pointermove", move); el.removeEventListener("pointerdown", down); window.removeEventListener("keydown", key);
    };
  }, [reduced]); // eslint-disable-line react-hooks/exhaustive-deps
};
