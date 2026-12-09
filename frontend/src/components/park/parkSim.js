// imperative 2D sim for the homepage pet park: React renders the pets once, this writes transforms each frame
export const CAST = [
  { id: "biscuit", name: "Biscuit", kind: "golden", role: "dog", size: 132, line: "has never had a bad day. ever." },
  { id: "toast", name: "Toast", kind: "corgi", role: "dog", size: 124, line: "tiny legs. huge ambition." },
  { id: "pepper", name: "Pepper", kind: "beagle", role: "dog", size: 126, line: "my nose has a nose." },
  { id: "mango", name: "Mango", kind: "cat", role: "bench", size: 116, line: "do not disturb. ever. thank you." },
  { id: "mochi", name: "Mochi", kind: "kitten", role: "tree", size: 84, line: "i climbed up. i live here now." },
  { id: "cotton", name: "Cotton", kind: "bunny", role: "rabbit", size: 84, line: "zoomies, but make it hoppy." },
  { id: "kiwi", name: "Kiwi", kind: "parrot", role: "parrot", size: 82, line: "pretty bird. very pretty bird." },
  { id: "shelly", name: "Shelly", kind: "tortoise", role: "tortoise", size: 100, line: "slow burner. worth the wait." },
];
export const MOBILE_IDS = ["biscuit", "toast", "mango", "kiwi", "shelly"];
export const POSES = {
  golden: ["run", "sniff", "jump", "sit"], corgi: ["run", "sniff", "jump", "sit"], beagle: ["run", "sniff", "jump", "sit"],
  cat: ["sleep", "peek"], kitten: ["sleep", "sit"], bunny: ["sit", "hop"], parrot: ["stand", "flap"], tortoise: ["walk"],
};
export const poseSrc = (kind, pose) => `/park/${({
  "cat:sleep": "pet_cat_sleep", "cat:peek": "pet_cat_peek", "kitten:sleep": "pet_kitten_sleep", "kitten:sit": "pet_cat_sit",
  "bunny:sit": "pet_bunny", "bunny:hop": "pet_bunny_hop", "parrot:stand": "pet_parrot_stand", "parrot:flap": "pet_parrot_flap", "tortoise:walk": "pet_tortoise",
})[`${kind}:${pose}`] || `pet_${kind}_${pose}`}.webp`;
export const youRole = (s) => ({ dog: "dog", cat: "napper", reptile: "tortoise" }[s] || "rabbit");
const YOU_SIZE = { dog: 112, napper: 92, rabbit: 84, tortoise: 90 };
const NAPS = ["bench", "tree", "napper"];
const G = 1600;
const PAW = '<svg viewBox="0 0 32 32" width="100%" height="100%"><g fill="currentColor"><ellipse cx="16" cy="21" rx="7" ry="6"/><circle cx="8" cy="12" r="3.2"/><circle cx="13.5" cy="7.5" r="3.2"/><circle cx="19.5" cy="7.5" r="3.2"/><circle cx="25" cy="12" r="3.2"/></g></svg>';

const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const rnd = (a, b) => a + Math.random() * (b - a);
const seeded = (id, k) => { let h = 7 + k * 131; for (const c of id) h = (h * 31 + c.charCodeAt(0)) >>> 0; return (h % 1000) / 1000; };

export const layout = (W, H, mobile) => {
  const k = mobile ? clamp(W / 650, 0.5, 0.62) : clamp(H / 720, 0.8, 1.3);
  const L = mobile
    ? { gTop: H * 0.72, gBot: H * 0.95, bench: { x: W * 0.21, base: H * 0.85, h: H * 0.1 }, tree: { x: W * 0.84, base: H * 0.78, h: H * 0.36 },
      lamp: { x: W * 0.62, base: H * 0.76, h: H * 0.2 }, pond: { x: W * 0.45, y: H * 0.905, rx: W * 0.11, ry: H * 0.018 },
      hydrant: { x: W * 0.93, base: H * 0.93, h: H * 0.06 }, extraTrees: [{ x: W * 0.06, base: H * 0.775, h: H * 0.09 }], frisbee: { x: W * 0.5, y: H * 0.925 } }
    : { gTop: H * 0.665, gBot: H * 0.94, bench: { x: W * 0.17, base: H * 0.82, h: H * 0.16 }, tree: { x: W * 0.87, base: H * 0.73, h: H * 0.56 },
      lamp: { x: W * 0.74, base: H * 0.71, h: H * 0.36 }, pond: { x: W * 0.42, y: H * 0.86, rx: W * 0.075, ry: H * 0.026 },
      hydrant: { x: W * 0.955, base: H * 0.9, h: H * 0.09 }, extraTrees: [{ x: W * 0.04, base: H * 0.73, h: H * 0.16 }, { x: W * 0.33, base: H * 0.685, h: H * 0.08 }, { x: W * 0.6, base: H * 0.69, h: H * 0.065 }],
      frisbee: { x: W * 0.56, y: H * 0.9 } };
  return { ...L, W, H, mobile, k, seat: { x: L.bench.x, y: L.bench.base - L.bench.h * 0.46 },
    branch: { x: L.tree.x - L.tree.h * 0.2, y: L.tree.base - L.tree.h * 0.235 }, perch: { x: L.lamp.x, y: L.lamp.base - L.lamp.h + L.lamp.h * 0.01 } };
};

export class ParkSim {
  constructor({ root, frisbee, prints, reduced, cb }) {
    Object.assign(this, { root, frEl: frisbee, prints, reduced, cb });
    this.pets = new Map(); this.raf = 0; this.active = false; this.ptr = null; this.g = null; this.L = null;
    this.fr = { state: "rest", gx: 0, gy: 0, z: 0, vx: 0, vz: 0, vgy: 0, spin: 0, loose: false, catcher: null, samples: [] };
  }

  setLayout(L) {
    const first = !this.L; this.L = L;
    this.pets.forEach((p) => { p.size = p.base * L.k; this.place(p, !first); });
    if (first || this.fr.state === "rest") Object.assign(this.fr, { gx: L.frisbee.x, gy: L.frisbee.y, z: 0, state: "rest", loose: false, catcher: null });
    this.draw();
  }

  sync() {
    const seen = new Set();
    this.root.querySelectorAll("[data-park-pet]").forEach((wrap) => {
      const id = wrap.dataset.parkPet; seen.add(id);
      let p = this.pets.get(id);
      if (!p) {
        p = { id, role: wrap.dataset.role, kind: wrap.dataset.kind, base: +wrap.dataset.size || YOU_SIZE[wrap.dataset.role] || 100, peekT: 0, x: 0, y: 0, z: 0, vz: 0, face: seeded(id, 3) > 0.5 ? 1 : -1, state: "idle", t: rnd(0.5, 3), sayT: 0, yawnT: rnd(6, 16), hopT: rnd(2, 5), acc: 0, side: 1 };
        this.pets.set(id, p);
        if (this.L) { p.size = p.base * this.L.k; this.place(p, false); }
      }
      Object.assign(p, { wrap, body: wrap.querySelector(".pp-body"), flip: wrap.querySelector(".pp-flip"), sayEl: wrap.querySelector(".pp-say"), shadow: wrap.querySelector(".pp-shadow"),
        imgs: Object.fromEntries([...wrap.querySelectorAll("img[data-pose]")].map((i) => [i.dataset.pose, i])), pose: null });
    });
    [...this.pets.keys()].forEach((id) => { if (!seen.has(id)) this.pets.delete(id); });
    this.draw();
  }

  groundPt(x, y) { const L = this.L; return { x: clamp(x, 30, L.W - 30), y: clamp(y, L.gTop + 8, L.gBot) }; }
  randGround(p, k = 0) {
    const L = this.L, r1 = k ? seeded(p.id, k) : Math.random(), r2 = k ? seeded(p.id, k + 1) : Math.random();
    return this.groundPt(L.W * (0.08 + 0.84 * r1), L.gTop + 10 + (L.gBot - L.gTop - 10) * r2);
  }

  place(p, keep) {
    const L = this.L;
    if (p.role === "bench") p.home = L.seat;
    else if (p.role === "tree") p.home = L.branch;
    else if (p.role === "parrot") p.home = L.perch;
    else if (p.role === "napper" && (!keep || !p.home)) p.home = this.randGround(p, 1);
    if (p.home && (["bench", "tree", "parrot"].includes(p.role) || !keep)) { p.x = p.home.x; p.y = p.home.y; p.state = p.role === "parrot" ? "perch" : "nap"; return; }
    if (p.role === "tortoise") { p.y = L.gBot - 4; p.x = keep ? clamp(p.x, p.size / 2, L.W - p.size / 2) : L.W * (0.15 + 0.5 * seeded(p.id, 2)); p.state = "crawl"; return; }
    if (keep) { Object.assign(p, this.groundPt(p.x, p.y)); return; }
    Object.assign(p, this.randGround(p, 4));
  }

  setActive(on) {
    this.active = on && !this.reduced;
    if (this.active && !this.raf) {
      this.last = performance.now();
      const step = (t) => { const dt = Math.min(0.05, (t - this.last) / 1000); this.last = t; this.tick(dt); this.draw(); this.raf = requestAnimationFrame(step); };
      this.raf = requestAnimationFrame(step);
    } else if (!this.active && this.raf) { cancelAnimationFrame(this.raf); this.raf = 0; }
  }
  destroy() { this.setActive(false); clearTimeout(this.g?.lp); this.pets.clear(); }

  toScene(e) { const r = this.root.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; }
  pointer(e) { this.ptr = this.toScene(e); }
  pos(id) { const p = this.pets.get(id); return p ? { x: p.x, y: p.y - p.size * this.scale(p), W: this.L.W } : null; }
  say(p, text, dur) { if (!p.sayEl) return; p.sayEl.textContent = text; p.sayEl.dataset.on = "1"; p.sayT = dur; }
  setOpen(id) { this.pets.forEach((p) => { p.open = p.id === id; }); this.draw(); }
  hover(id, on) { const p = this.pets.get(id); if (!p || (on && ["goto", "chase", "carry"].includes(p.state))) return false; p.hover = on; return true; }
  isGround(p) { return !["bench", "tree", "parrot"].includes(p.role) || p.home?.ground; }

  moveTo(p, tx, ty, speed, dt) {
    const dx = tx - p.x, dy = ty - p.y, d = Math.hypot(dx, dy);
    if (Math.abs(dx) > 3) p.face = dx > 0 ? 1 : -1;
    if (d < 4) { p.moving = false; return true; }
    const s = Math.min(d, speed * this.L.k * dt);
    p.x += (dx / d) * s; p.y += (dy / d) * s; p.moving = true; p.acc += s;
    return false;
  }

  tick(dt) {
    this.tickFrisbee(dt);
    this.pets.forEach((p) => {
      if (p.sayT > 0 && (p.sayT -= dt) <= 0 && p.sayEl) p.sayEl.dataset.on = "0";
      if (p.peekT > 0) p.peekT -= dt;
      if (p.drag) return;
      if ((p.z > 0 || p.vz > 0) && p.state !== "flyhome") { p.vz -= G * dt; p.z = Math.max(0, p.z + p.vz * dt); if (p.z === 0) p.vz = 0; }
      p.moving = false;
      if (p.hover || p.open) { if (this.ptr) p.face = this.ptr.x > p.x ? 1 : -1; return; }
      if (p.state === "boop") { if ((p.t -= dt) <= 0) this.afterBoop(p); return; }
      this[p.role === "napper" || p.role === "bench" || p.role === "tree" ? "nap" : p.role](p, dt);
    });
  }

  dog(p, dt) {
    const f = this.fr, L = this.L;
    if (f.loose && !["chase", "carry"].includes(p.state)) p.state = "chase";
    switch (p.state) {
      case "chase": {
        if (!f.loose) { p.state = "idle"; p.t = 0.8; break; }
        if (f.state === "carried" && f.catcher !== p) { p.state = "idle"; p.t = 1.5; this.say(p, "aw", 1.2); break; }
        if (f.state === "held") break;
        this.moveTo(p, f.gx, f.gy, p.fast || (p.fast = rnd(230, 300)), dt);
        const near = Math.abs(p.x - f.gx) < p.size * 0.45 && Math.abs(p.y - f.gy) < 32;
        if (near && p.z === 0 && !f.catcher) {
          if (f.state === "fly" && f.z > 10 && f.z < p.size * 1.7) { p.vz = Math.sqrt(2 * G * Math.max(40, f.z * 0.9)); this.catchBy(p, 0.16); }
          else if (f.state !== "fly") this.catchBy(p, 0);
        }
        break;
      }
      case "carry": {
        const d = this.groundPt((this.ptr || L.frisbee).x, (this.ptr || L.frisbee).y);
        if (this.moveTo(p, d.x - p.face * p.size * 0.3, d.y, 210, dt) && p.z === 0) {
          Object.assign(f, { state: "rest", gx: clamp(p.x + p.face * p.size * 0.42, 24, L.W - 24), gy: p.y + 2, z: 0, vx: 0, loose: false, catcher: null });
          p.state = "idle"; p.t = 2.6; this.say(p, "again?", 2);
        }
        break;
      }
      case "toSniff": {
        const o = p.other;
        if (!o || o.drag || o.state === "chase") { p.state = "idle"; p.t = 1; break; }
        if (this.moveTo(p, o.x + (p.x < o.x ? -1 : 1) * (o.size + p.size) * 0.4, o.y, 95, dt)) {
          p.state = "sniff"; p.t = 1.8; p.face = o.x > p.x ? 1 : -1; this.say(p, "sniff sniff", 1.6);
          if (["idle", "walk"].includes(o.state)) { o.state = "sniff"; o.t = 1.8; o.face = -p.face; }
        }
        break;
      }
      case "goto":
        if (p.acc > p.size * 0.3) { p.acc = 0; p.side = -p.side; this.print(p.x + p.side * 6, p.y - 4, p.face > 0 ? 90 : -90); }
        if (this.moveTo(p, p.spot.x - p.face * p.size * 0.3, p.spot.y, 200, dt)) { p.state = "sniff"; p.t = 2; this.say(p, "sniff sniff", 1.8); }
        break;
      case "walk":
        if (this.moveTo(p, p.target.x, p.target.y, 70, dt)) { p.state = "idle"; p.t = rnd(1.5, 4); }
        break;
      case "zoom":
        if (this.moveTo(p, p.target.x, p.target.y, 240, dt)) {
          if (--p.zn > 0) p.target = this.randGround(p); else { p.state = "idle"; p.t = rnd(2, 4); }
        }
        break;
      case "sniff":
        if ((p.t -= dt) <= 0) { p.state = "idle"; p.t = rnd(1, 3); }
        break;
      default: {
        if ((p.t -= dt) > 0) break;
        const mate = [...this.pets.values()].find((o) => o !== p && o.role === "dog" && ["idle", "walk"].includes(o.state) && !o.drag && !o.hover);
        const r = Math.random();
        if (mate && r < 0.45) { p.state = "toSniff"; p.other = mate; }
        else if (r < 0.6) { p.state = "zoom"; p.zn = 3; p.target = this.randGround(p); this.say(p, "zoomies!", 1.4); }
        else { p.state = "walk"; p.target = this.randGround(p); }
      }
    }
  }

  nap(p, dt) {
    p.state = "nap";
    if ((p.yawnT -= dt) <= 0) { p.yawnT = rnd(12, 22); if (p.sayT <= 0) this.say(p, "yawn~", 1.5); }
  }

  rabbit(p, dt) {
    if (p.state === "walk") {
      if (p.z === 0) {
        if (Math.hypot(p.target.x - p.x, p.target.y - p.y) < 6) { p.state = "idle"; p.t = rnd(2, 5); return; }
        p.vz = 330;
      }
      this.moveTo(p, p.target.x, p.target.y, 110, dt);
      return;
    }
    if ((p.t -= dt) <= 0) { p.state = "walk"; p.target = this.randGround(p); }
  }

  parrot(p, dt) {
    const h = p.home;
    if (p.state === "away") { if ((p.t -= dt) <= 0) p.state = "flyhome"; return; }
    if (p.state === "flyhome") {
      p.z = Math.abs(Math.sin(performance.now() / 120)) * 6;
      if (this.moveTo(p, h.x, h.y, 260, dt)) { p.z = 0; p.state = "perch"; }
      return;
    }
    p.state = "perch";
    if ((p.hopT -= dt) <= 0 && p.z === 0) {
      p.hopT = rnd(2.5, 6); p.vz = 260; p.face = -p.face;
      if (Math.random() < 0.3 && p.sayT <= 0) this.say(p, "squawk!", 1.2);
    }
  }

  tortoise(p, dt) {
    p.state = "crawl"; p.dir = p.dir || p.face;
    const L = this.L, edge = p.size * 0.5;
    if ((p.dir > 0 && p.x > L.W - edge) || (p.dir < 0 && p.x < edge)) { p.dir = -p.dir; if (p.sayT <= 0) this.say(p, "…ok, the other way", 2.2); }
    this.moveTo(p, p.x + p.dir * 20, p.y, 9, dt);
  }

  catchBy(p, delay) { this.fr.catcher = p; this.fr.catchT = delay; }
  tickFrisbee(dt) {
    const f = this.fr, L = this.L;
    if (!L) return;
    if (f.catcher && f.state !== "carried" && (f.catchT -= dt) <= 0) {
      f.state = "carried"; f.catcher.state = "carry";
    }
    if (f.state === "fly") {
      f.gx += f.vx * dt; f.gy = clamp(f.gy + f.vgy * dt, L.gTop + 8, L.gBot); f.vz -= 620 * dt; f.z += f.vz * dt;
      f.vx *= 1 - 0.25 * dt; f.spin += 900 * dt;
      if (f.gx < 24 || f.gx > L.W - 24) { f.vx *= -0.6; f.gx = clamp(f.gx, 24, L.W - 24); }
      if (f.z <= 0) { f.z = 0; f.state = "ground"; }
    } else if (f.state === "ground") {
      f.gx = clamp(f.gx + f.vx * dt, 24, L.W - 24); f.vx *= Math.max(0, 1 - 4 * dt); f.spin += f.vx * dt * 2;
    } else if (f.state === "carried") {
      const c = f.catcher;
      f.gx = c.x + c.face * c.size * 0.3; f.gy = c.y + 1; f.z = c.z + c.size * 0.42 * this.scale(c); f.spin = c.face * 20;
    }
  }

  frDown(e) {
    if (this.reduced) return;
    const f = this.fr;
    if (f.catcher) { f.catcher.state = "idle"; f.catcher.t = 1; f.catcher = null; }
    f.state = "held"; f.samples = []; e.currentTarget.setPointerCapture?.(e.pointerId);
    this.frMove(e);
  }
  frMove(e) {
    const f = this.fr;
    if (f.state !== "held") return;
    const s = this.toScene(e);
    f.gx = clamp(s.x, 24, this.L.W - 24); f.z = Math.max(0, f.gy - s.y);
    f.samples.push({ t: performance.now(), x: s.x, y: s.y }); if (f.samples.length > 8) f.samples.shift();
  }
  frUp() {
    const f = this.fr;
    if (f.state !== "held") return;
    const now = performance.now(), sm = f.samples.filter((s) => now - s.t < 110);
    let vx = 0, vy = 0;
    if (sm.length > 1) { const a = sm[0], b = sm[sm.length - 1], dt = Math.max(0.016, (b.t - a.t) / 1000); vx = (b.x - a.x) / dt; vy = (b.y - a.y) / dt; }
    this.throwF(vx, vy);
  }
  throwF(vx, vy) {
    const f = this.fr;
    if (Math.hypot(vx, vy) < 150) { vx = (f.gx > this.L.W / 2 ? -1 : 1) * rnd(420, 620); vy = -rnd(600, 900); }
    Object.assign(f, { vx: clamp(vx * 0.85, -1300, 1300), vz: clamp(-vy * 0.75, 260, 950), vgy: clamp(vy * 0.1, -90, 90), state: "fly", loose: true, catcher: null });
    const cat = [...this.pets.values()].find((p) => NAPS.includes(p.role) && !p.drag);
    if (cat) { cat.peekT = 1.7; this.say(cat, "*opens one eye*", 1.6); setTimeout(() => { if (this.pets.has(cat.id) && cat.sayT <= 0.1) this.say(cat, "…nope. zzz", 1.6); }, 1700); }
    this.cb.onThrow?.();
  }
  keyThrow() { if (!this.reduced && this.fr.state !== "held") { this.fr.z = 0; this.throwF((Math.random() < 0.5 ? -1 : 1) * 600, -850); } }

  grass(e) {
    if (this.reduced) return;
    const s = this.toScene(e), L = this.L;
    if (s.y < L.gTop - 10) return;
    const spot = this.groundPt(s.x, s.y);
    this.print(spot.x, spot.y - 4, 0, "park-spot");
    const dogs = [...this.pets.values()].filter((p) => p.role === "dog" && !p.drag && !p.hover && !["chase", "carry", "boop", "zoom"].includes(p.state));
    if (!dogs.length) return;
    const d = dogs.sort((a, b) => Math.hypot(a.x - spot.x, a.y - spot.y) - Math.hypot(b.x - spot.x, b.y - spot.y))[0];
    d.state = "goto"; d.spot = spot; d.acc = 0;
  }

  print(x, y, ang, cls = "park-print") {
    if (!this.prints) return;
    const s = document.createElement("span");
    s.className = cls; s.style.transform = `translate(${x - 9}px, ${y - 9}px) rotate(${ang}deg)`;
    if (cls === "park-print") s.innerHTML = PAW;
    s.addEventListener("animationend", () => s.remove());
    this.prints.appendChild(s);
    while (this.prints.childElementCount > 80) this.prints.firstChild.remove();
  }

  petDown(id, e) {
    if (this.reduced) return;
    const p = this.pets.get(id);
    if (!p) return;
    this.g = { p, pid: e.pointerId, sx: e.clientX, sy: e.clientY, type: e.pointerType, dragging: false };
    e.currentTarget.setPointerCapture?.(e.pointerId);
    if (e.pointerType !== "mouse") this.g.lp = setTimeout(() => this.beginDrag(), 380);
  }
  petMove(e) {
    const g = this.g;
    if (!g || g.pid !== e.pointerId) return;
    const d = Math.hypot(e.clientX - g.sx, e.clientY - g.sy);
    if (!g.dragging) {
      if (g.type === "mouse" && d > 6) this.beginDrag();
      else if (g.type !== "mouse" && d > 12) { clearTimeout(g.lp); this.g = null; return; }
    }
    if (g.dragging) { const s = this.toScene(e); g.p.x = clamp(s.x, 20, this.L.W - 20); g.p.y = clamp(s.y + g.p.size * 0.45, 20, this.L.H); this.draw(); }
  }
  petUp() {
    const g = this.g;
    this.g = null;
    if (!g) return false;
    clearTimeout(g.lp);
    if (!g.dragging) return false;
    this.dropPet(g.p);
    return true;
  }
  beginDrag() {
    const g = this.g;
    if (!g) return;
    const p = g.p, f = this.fr;
    g.dragging = true; p.drag = true; p.hover = false; p.z = 0; p.vz = 0;
    if (f.catcher === p) Object.assign(f, { state: "ground", catcher: null, z: 0, vx: 0 });
    navigator.vibrate?.(12);
    this.cb.onDragStart?.(p.id);
    this.draw();
  }
  dropPet(p) {
    p.drag = false;
    let best = null, bd = 1e9;
    this.pets.forEach((o) => { if (o !== p) { const d = Math.hypot(o.x - p.x, (o.y - p.y) * 1.3); if (d < bd) { bd = d; best = o; } } });
    if (best && bd < (p.size + best.size) * 0.55) return this.boop(p, best);
    this.settle(p);
  }
  settle(p) {
    const L = this.L;
    if (p.role === "parrot") { p.state = "away"; p.t = 4; return; }
    const gy = p.y < L.gTop + 8 ? L.gTop + 12 + (L.gBot - L.gTop) * 0.35 * Math.random() : clamp(p.y, L.gTop + 8, L.gBot);
    p.z = Math.max(0, gy - p.y); p.vz = 0; p.y = gy; p.x = clamp(p.x, 30, L.W - 30);
    if (NAPS.includes(p.role)) p.home = { x: p.x, y: p.y, ground: true };
    if (p.role === "tortoise") p.y = gy;
    p.state = NAPS.includes(p.role) ? "nap" : "idle"; p.t = 1.5;
  }
  boop(a, b) {
    const side = a.x < b.x ? -1 : 1;
    a.x = clamp(b.x + side * (b.size * 0.45 + a.size * 0.4), 30, this.L.W - 30); a.y = b.y; a.z = 0;
    a.face = b.x > a.x ? 1 : -1; b.face = -a.face;
    [a, b].forEach((p) => { p.prev = p.state; p.state = "boop"; p.t = 2.4; });
    if (this.fr.catcher === b) Object.assign(this.fr, { state: "ground", catcher: null, z: 0, vx: 0 });
    this.draw();
    const top = Math.min(a.y - a.size * this.scale(a), b.y - b.size * this.scale(b));
    this.say(a, "boop!", 1.6);
    this.cb.onBoop?.(a.id, b.id, (a.x + b.x) / 2, top);
  }
  afterBoop(p) {
    if (p.role === "parrot") { p.state = Math.hypot(p.x - p.home.x, p.y - p.home.y) > 8 ? "away" : "perch"; p.t = 1.5; return; }
    if (this.isGround(p) && p.y < this.L.gTop) return this.settle(p);
    if (NAPS.includes(p.role) && Math.hypot(p.x - p.home.x, p.y - p.home.y) > 8) p.home = { x: p.x, y: p.y, ground: true };
    p.state = NAPS.includes(p.role) ? "nap" : p.role === "tortoise" ? "crawl" : "idle"; p.t = 1.5;
  }

  scale(p) {
    const L = this.L;
    if (!L) return 1;
    if (p.drag) return 1.12;
    if (p.y < L.gTop) return 0.95;
    return 0.84 + 0.26 * clamp((p.y - L.gTop) / (L.gBot - L.gTop), 0, 1);
  }
  anim(p) {
    if (p.drag) return "drag";
    if (p.hover || p.open) return "look";
    if (p.state === "boop") return "boop";
    if (p.role === "tortoise") return this.reduced ? "still" : "crawl";
    if (NAPS.includes(p.role)) return "nap";
    if (p.moving) return p.role === "rabbit" ? "hop" : "trot";
    return p.role === "rabbit" ? "twitch" : p.role === "parrot" ? "perch" : "idle";
  }
  pose(p) {
    const up = p.z > 2, k = p.kind, look = p.hover || p.open;
    if (!k) return null;
    if (["golden", "corgi", "beagle"].includes(k)) return p.drag || up ? "jump" : look ? "sit" : ["sniff", "boop"].includes(p.state) ? "sniff" : p.moving || p.state === "carry" ? "run" : "sit";
    if (k === "cat") return p.drag || look || p.peekT > 0 || p.state === "boop" ? "peek" : "sleep";
    if (k === "kitten") return p.drag || look || p.peekT > 0 || p.state === "boop" ? "sit" : "sleep";
    if (k === "bunny") return up || p.drag ? "hop" : "sit";
    if (k === "parrot") return up || p.drag || p.state === "flyhome" || (p.sayT > 0 && p.sayEl?.textContent === "squawk!") ? "flap" : "stand";
    return "walk";
  }
  draw() {
    if (!this.L) return;
    this.pets.forEach((p) => {
      if (!p.wrap) return;
      const s = this.scale(p);
      p.wrap.style.transform = `translate3d(${(p.x - p.size / 2).toFixed(1)}px, ${(p.y - p.size).toFixed(1)}px, 0) scale(${s.toFixed(3)})`;
      p.wrap.style.width = p.wrap.style.height = `${p.size}px`;
      p.wrap.style.zIndex = p.drag ? 9500 : p.open ? 9000 : Math.round(p.y);
      p.body.style.transform = `translateY(${(-p.z).toFixed(1)}px)`;
      p.flip.style.transform = `scaleX(${p.face})`;
      if (p.shadow) p.shadow.style.transform = `translateX(-50%) scale(${(1 - Math.min(p.z, 220) / 300).toFixed(2)})`;
      const a = this.anim(p);
      if (p.wrap.dataset.anim !== a) p.wrap.dataset.anim = a;
      if (p.wrap.dataset.state !== p.state) p.wrap.dataset.state = p.state;
      const ps = this.pose(p);
      if (ps && ps !== p.pose && p.imgs?.[ps]) { if (p.pose && p.imgs[p.pose]) p.imgs[p.pose].dataset.on = "0"; p.imgs[ps].dataset.on = "1"; p.pose = ps; p.wrap.dataset.pose = ps; }
    });
    const f = this.fr, el = this.frEl;
    if (el) {
      el.style.transform = `translate3d(${(f.gx - 26).toFixed(1)}px, ${(f.gy - f.z - 14).toFixed(1)}px, 0)`;
      el.firstChild.style.transform = `rotate(${f.spin.toFixed(0)}deg) scaleY(${f.state === "fly" ? 0.75 : 0.6})`;
      el.style.zIndex = f.state === "carried" ? Math.round(f.catcher.y) + 1 : Math.round(f.gy);
      if (el.dataset.state !== f.state) el.dataset.state = f.state;
      const sh = el.nextSibling;
      if (sh) sh.style.transform = `translate3d(${(f.gx - 20).toFixed(1)}px, ${(f.gy - 5).toFixed(1)}px, 0) scale(${(1 - Math.min(f.z, 240) / 320).toFixed(2)})`;
    }
  }
}
