// Game sounds, all made live with the Web Audio API (no sound files, so nothing to license).
// Browsers only allow sound after the person clicks or presses a key, so call unlock() from one.
import { settings } from "./settings.js";

const MAX_ENGINES = 8;

export class GameAudio {
  constructor() {
    this.ctx = null;
    this.master = null;
    this.engines = new Map(); // pid -> { osc, sub, filter, gain }
    this.lastCount = "";
    this.lastPhase = "";
    this.lastBumpAt = 0;
  }

  // Creates (or resumes) the audio engine. Safe to call on every click.
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
      this.master = this.ctx.createGain();
      this.master.gain.value = settings.sound ? 0.8 : 0;
      this.master.connect(this.ctx.destination);
      this.noise = makeNoise(this.ctx);
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }

  get ready() {
    return !!this.ctx && this.ctx.state === "running";
  }

  // Frees the audio engine (when the host switches to another game).
  close() {
    for (const e of this.engines.values()) this.stopEngine(e);
    this.engines.clear();
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  setEnabled(on) {
    if (!this.master) return;
    this.master.gain.setTargetAtTime(on ? 0.8 : 0, this.ctx.currentTime, 0.05);
  }

  // Called every frame with the race and the events since the last frame.
  update(race, events = []) {
    if (!this.ready) return;
    this.updateEngines(race);
    this.countdownBeeps(race);
    for (const ev of events) {
      if (ev.kind === "bump" || ev.kind === "wall") this.bump(ev.power ?? 0.5);
      else if (ev.kind === "boost" || ev.kind === "driftBoost") this.boost();
      else if (ev.kind === "itemPick") { this.tone(660, 0.08, "square", 0.08); this.tone(990, 0.12, "square", 0.08, 0.07); }
      else if (ev.kind === "itemUse") this.itemUse(ev.item);
      else if (ev.kind === "rocketBoom") this.explosion();
      else if (ev.kind === "spinOut") this.sweep(700, 160, 0.5, "triangle", 0.12);
      else if (ev.kind === "shieldBlock") this.tone(1568, 0.25, "sine", 0.15);
      else if (ev.kind === "lap") this.chime();
      else if (ev.kind === "finish") ev.place === 1 ? this.victory() : this.ding();
    }
  }

  // Words for the sounds this frame, for captions (render/captions.js). Works with the sound off.
  cues(race, events = []) {
    const out = [];
    const who = (pid) => { const n = race.cars.get(pid)?.name; return n ? `: ${n}` : ""; };
    let count = "";
    if (race.phase === "countdown") count = String(Math.min(3, Math.max(1, Math.ceil(race.countdown))));
    if (count && count !== this.cueCount) out.push(`Beep ${count}`);
    if (race.phase === "racing" && this.cuePhase === "countdown") out.push("GO horn");
    this.cueCount = count;
    this.cuePhase = race.phase;
    const ITEMS = { rocket: "Rocket launch", oil: "Oil splat", shield: "Shield hum", magnet: "Magnet buzz" };
    for (const ev of events) {
      if (ev.kind === "bump" || ev.kind === "wall") out.push("Thud");
      else if (ev.kind === "boost" || ev.kind === "driftBoost") out.push(`Boost whoosh${who(ev.pid)}`);
      else if (ev.kind === "itemPick") out.push(`Item chime${who(ev.pid)}`);
      else if (ev.kind === "itemUse") out.push(`${ITEMS[ev.item] ?? "Item"}${who(ev.pid)}`);
      else if (ev.kind === "rocketBoom") out.push("Explosion");
      else if (ev.kind === "spinOut") out.push(`Spin-out${who(ev.pid)}`);
      else if (ev.kind === "shieldBlock") out.push(`Shield ping${who(ev.pid)}`);
      else if (ev.kind === "lap") out.push(`Lap chime${who(ev.pid)}`);
      else if (ev.kind === "finish") out.push(`${ev.place === 1 ? "Victory fanfare" : "Finish ding"}${who(ev.pid)}`);
    }
    return out;
  }

  // ---------- Engines: one hum per car, pitch follows speed ----------
  updateEngines(race) {
    const running = race.phase === "racing" || race.phase === "countdown";
    const cars = running ? [...race.cars.values()].filter((c) => c.connected !== false).slice(0, MAX_ENGINES) : [];
    const live = new Set(cars.map((c) => c.pid));
    for (const [pid, e] of this.engines) {
      if (!live.has(pid)) { this.stopEngine(e); this.engines.delete(pid); }
    }
    // Many engines at once get quieter each, so the total stays about the same.
    const each = cars.length ? 0.11 / Math.sqrt(cars.length) : 0;
    const t = this.ctx.currentTime;
    for (const car of cars) {
      let e = this.engines.get(car.pid);
      if (!e) this.engines.set(car.pid, (e = this.startEngine()));
      const v = car.v ?? 0;
      const f = 48 + v * 0.34 + (car.boostLeft > 0 ? 25 : 0);
      e.osc.frequency.setTargetAtTime(f, t, 0.06);
      e.sub.frequency.setTargetAtTime(f / 2, t, 0.06);
      e.filter.frequency.setTargetAtTime(350 + v * 2.4, t, 0.08);
      e.gain.gain.setTargetAtTime(car.finished ? each * 0.4 : each, t, 0.1);
    }
  }

  startEngine() {
    const c = this.ctx;
    const osc = c.createOscillator();
    osc.type = "sawtooth";
    const sub = c.createOscillator();
    sub.type = "square";
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 2;
    const gain = c.createGain();
    gain.gain.value = 0;
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(gain).connect(this.master);
    osc.start();
    sub.start();
    return { osc, sub, filter, gain };
  }

  stopEngine(e) {
    const t = this.ctx.currentTime;
    e.gain.gain.setTargetAtTime(0, t, 0.08);
    e.osc.stop(t + 0.5);
    e.sub.stop(t + 0.5);
  }

  // ---------- One-off sounds ----------
  countdownBeeps(race) {
    let label = "";
    if (race.phase === "countdown") label = String(Math.min(3, Math.max(1, Math.ceil(race.countdown))));
    if (label && label !== this.lastCount) this.tone(440, 0.18, "square", 0.12);
    if (race.phase === "racing" && this.lastPhase === "countdown") this.tone(880, 0.45, "square", 0.14);
    this.lastCount = label;
    this.lastPhase = race.phase;
  }

  bump(power) {
    const now = performance.now();
    if (now - this.lastBumpAt < 70) return; // a pile-up shouldn't turn into a buzz
    this.lastBumpAt = now;
    const c = this.ctx, t = c.currentTime;
    this.noiseBurst({ type: "lowpass", freq: 1100, gain: 0.75 * power, attack: 0.002, decay: 0.2 });
    const o = c.createOscillator();
    const g = c.createGain();
    o.frequency.setValueAtTime(130, t);
    o.frequency.exponentialRampToValueAtTime(45, t + 0.15);
    g.gain.setValueAtTime(0.45 * power, t);
    g.gain.exponentialRampToValueAtTime(0.001, t + 0.18);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 0.2);
  }

  boost() {
    this.noiseBurst({ type: "bandpass", freq: 300, freqTo: 2600, q: 1.2, gain: 0.3, attack: 0.08, decay: 0.55 });
    this.sweep(180, 540, 0.4, "sawtooth", 0.05);
  }

  itemUse(item) {
    if (item === "rocket") this.sweep(220, 880, 0.35, "sawtooth", 0.06);
    else if (item === "oil") this.noiseBurst({ type: "lowpass", freq: 500, gain: 0.3, attack: 0.01, decay: 0.25 });
    else if (item === "shield") { this.tone(523, 0.2, "sine", 0.12); this.tone(1047, 0.3, "sine", 0.1, 0.08); }
    else if (item === "magnet") this.sweep(300, 600, 0.6, "square", 0.04);
  }

  explosion() {
    this.noiseBurst({ type: "lowpass", freq: 700, gain: 0.8, attack: 0.005, decay: 0.6 });
    this.sweep(160, 40, 0.5, "sine", 0.4);
  }

  chime() {
    this.tone(784, 0.14, "triangle", 0.2);
    this.tone(1175, 0.22, "triangle", 0.2, 0.12);
  }

  // Someone joined the lobby.
  join() {
    if (!this.ready) return;
    this.tone(660, 0.1, "triangle", 0.15);
    this.tone(990, 0.16, "triangle", 0.15, 0.09);
  }

  ding() {
    this.tone(1047, 0.3, "triangle", 0.18);
  }

  victory() {
    [523, 659, 784, 1047].forEach((f, i) => this.tone(f, 0.16, "triangle", 0.18, i * 0.12));
    for (const f of [523, 659, 784, 1047]) this.tone(f, 0.7, "triangle", 0.1, 0.52);
  }

  // ---------- Building blocks ----------
  tone(freq, dur, type, vol, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.value = freq;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(vol, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  sweep(from, to, dur, type, vol) {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator();
    const g = c.createGain();
    o.type = type;
    o.frequency.setValueAtTime(from, t);
    o.frequency.exponentialRampToValueAtTime(to, t + dur);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    o.connect(g).connect(this.master);
    o.start(t);
    o.stop(t + dur + 0.05);
  }

  noiseBurst({ type, freq, freqTo, q = 1, gain, attack, decay }) {
    const c = this.ctx, t = c.currentTime;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = type;
    f.Q.value = q;
    f.frequency.setValueAtTime(freq, t);
    if (freqTo) f.frequency.exponentialRampToValueAtTime(freqTo, t + attack + decay);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    src.connect(f).connect(g).connect(this.master);
    src.start(t);
    src.stop(t + attack + decay + 0.05);
  }
}

// One second of white noise, reused for every hiss and thud.
function makeNoise(ctx) {
  const buf = ctx.createBuffer(1, ctx.sampleRate, ctx.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return buf;
}

// Unlocks audio on the first click, tap or key press anywhere on the page.
export function unlockOnFirstGesture(audio) {
  const go = () => audio.unlock();
  for (const type of ["pointerdown", "keydown"]) addEventListener(type, go, { passive: true });
}
