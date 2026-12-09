// "zoomies lo-fi": a tiny procedurally generated loop (WebAudio, no samples, so no licensing)
let ctx = null, timer = null, master = null;
const CHORDS = [[57, 60, 64, 67], [53, 57, 60, 64], [55, 59, 62, 65], [52, 55, 59, 62]];
const hz = (m) => 440 * 2 ** ((m - 69) / 12);

const note = (t, m, len, gain, type = "triangle") => {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.type = type; o.frequency.value = hz(m);
  g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(gain, t + 0.04); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
  o.connect(g).connect(master); o.start(t); o.stop(t + len + 0.05);
};
const kick = (t) => {
  const o = ctx.createOscillator(), g = ctx.createGain();
  o.frequency.setValueAtTime(120, t); o.frequency.exponentialRampToValueAtTime(40, t + 0.18);
  g.gain.setValueAtTime(0.5, t); g.gain.exponentialRampToValueAtTime(0.0001, t + 0.22);
  o.connect(g).connect(master); o.start(t); o.stop(t + 0.25);
};

const bar = (start, i) => {
  const beat = 60 / 76, c = CHORDS[i % 4];
  c.forEach((m) => note(start, m, beat * 3.6, 0.05));
  [0, 2].forEach((b) => kick(start + b * beat));
  [c[3] + 12, c[2] + 12, c[1] + 12, c[2] + 12].forEach((m, k) => note(start + k * beat + beat / 2, m, beat * 0.9, 0.035, "sine"));
};

export const isPlaying = () => !!timer;
export const play = async () => {
  if (timer) return;
  ctx = ctx || new (window.AudioContext || window.webkitAudioContext)();
  await ctx.resume();
  master = ctx.createGain(); master.gain.value = 0.6;
  const lp = ctx.createBiquadFilter(); lp.type = "lowpass"; lp.frequency.value = 1400;
  master.connect(lp).connect(ctx.destination);
  const barLen = (60 / 76) * 4;
  let i = 0, next = ctx.currentTime + 0.05;
  const tick = () => { while (next < ctx.currentTime + 0.6) { bar(next, i++); next += barLen; } };
  tick(); timer = setInterval(tick, 200);
};
export const stop = () => {
  clearInterval(timer); timer = null;
  if (master) { master.gain.setTargetAtTime(0, ctx.currentTime, 0.05); master = null; }
};
