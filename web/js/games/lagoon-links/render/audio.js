// Lagoon Links' sounds, made live with the Web Audio API (nothing to license): the tock of the
// putter, balls rolling over felt, knocks off the wooden borders, rubber bumpers, the rattle of the
// cup and the clunk of a ball dropping in, splashes, the hollow pipes, waves on the beach, and a
// few marimba notes between holes. It reuses GameAudio's engine and building blocks.
import { GameAudio } from "../../../render/audio.js";

const MARIMBA = [523.25, 587.33, 659.25, 783.99, 880, 1046.5]; // C major pentatonic, for the island

export class LinksAudio extends GameAudio {
  constructor() {
    super();
    this.roll = null; // the rolling layer: noise through a low filter, louder the faster balls roll
    this.waves = null;
    this.last = new Map(); // pid → { x, z }: how far each ball moved since the last frame
    this.knocks = 0; // wall knocks in the last moment (a pile-up plays once)
  }

  update(game, events = [], dt = 1 / 60) {
    if (!this.ready) return;
    this.updateRolling(game, dt);
    this.updateWaves(game);
    const knocks = events.filter((ev) => ev.kind === "wall");
    if (knocks.length) this.knock(Math.max(...knocks.map((ev) => ev.power ?? 0.3)));
    for (const ev of events) {
      if (ev.kind === "putt") this.tock(ev.power);
      else if (ev.kind === "bumper") this.boing(ev.power ?? 0.5);
      else if (ev.kind === "lip") this.rattle();
      else if (ev.kind === "cup") this.clunk();
      else if (ev.kind === "holed") this.cheer(ev.strokes - ev.par, ev.strokes === 1);
      else if (ev.kind === "water") ev.splash ? this.splash() : this.tone(220, 0.2, "triangle", 0.08);
      else if (ev.kind === "pipeIn") this.pipe(1);
      else if (ev.kind === "pipeOut") this.pipe(0.7);
      else if (ev.kind === "intro") this.arpeggio([0, 2, 4, 5], 0.13);
      else if (ev.kind === "play") this.arpeggio([4, 5], 0.1);
      else if (ev.kind === "hurry") for (let i = 0; i < 3; i++) this.tone(1760, 0.05, "square", 0.05, i * 0.25);
      else if (ev.kind === "holeOver") this.arpeggio([5, 4, 2, 4], 0.12);
      else if (ev.kind === "gameOver") this.victory();
    }
  }

  // Words for the sounds this frame, for captions (render/captions.js). Works with the sound off.
  cues(game, events = []) {
    const out = [];
    const name = (pid) => game.players?.get(pid)?.name ?? "someone";
    if (events.some((ev) => ev.kind === "wall" && (ev.power ?? 0) > 0.25)) out.push("Knock off the border");
    for (const ev of events) {
      if (ev.kind === "putt") out.push(`Putt: ${name(ev.pid)}`);
      else if (ev.kind === "bumper") out.push(`Boing: ${name(ev.pid)} hit a bumper`);
      else if (ev.kind === "lip") out.push(`Rattle: ${name(ev.pid)} lipped out`);
      else if (ev.kind === "cup") out.push(`Clunk: ${name(ev.pid)} is in the cup`);
      else if (ev.kind === "holed" && ev.strokes - ev.par <= -1) out.push(`Cheer: ${name(ev.pid)}`);
      else if (ev.kind === "water" && ev.splash) out.push(`Splash: ${name(ev.pid)} is in the water`);
      else if (ev.kind === "pipeIn") out.push(`Hollow whoomp: ${name(ev.pid)} went down the pipe`);
      else if (ev.kind === "intro") out.push("Marimba: next hole");
      else if (ev.kind === "hurry") out.push("Ticking: time nearly up");
      else if (ev.kind === "gameOver") out.push(`Victory fanfare: ${name(ev.pid)}`);
    }
    return out;
  }

  // ---------- Rolling and the sea ----------
  updateRolling(game, dt) {
    let speed = 0;
    const seen = new Set();
    for (const [pid, p] of game.players ?? []) {
      const b = p.ball;
      if (!b) continue;
      seen.add(pid);
      const prev = this.last.get(pid);
      if (prev && b.state === "roll" && dt > 0) speed += Math.min(8, Math.hypot(b.x - prev.x, b.z - prev.z) / dt);
      this.last.set(pid, { x: b.x, z: b.z });
    }
    for (const pid of this.last.keys()) if (!seen.has(pid)) this.last.delete(pid);
    if (!this.roll) this.roll = this.loop("lowpass", 300, 0.7);
    const level = Math.min(1, speed / 7);
    const t = this.ctx.currentTime;
    this.roll.gain.gain.setTargetAtTime(level * 0.16, t, 0.06);
    this.roll.filter.frequency.setTargetAtTime(160 + level * 420, t, 0.08);
  }

  updateWaves(game) {
    const on = game.phase !== "lobby";
    if (!this.waves) {
      this.waves = this.loop("lowpass", 500, 0.5);
      // A slow swell in and out, like waves on the beach.
      const c = this.ctx;
      const lfo = c.createOscillator();
      lfo.frequency.value = 0.11;
      const depth = c.createGain();
      depth.gain.value = 260;
      lfo.connect(depth).connect(this.waves.filter.frequency);
      lfo.start();
      this.waves.lfo = lfo;
    }
    this.waves.gain.gain.setTargetAtTime(on ? 0.05 : 0.025, this.ctx.currentTime, 0.5);
  }

  // A looping noise source through a filter, silent until its gain is raised.
  loop(type, freq, q) {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = type;
    filter.frequency.value = freq;
    filter.Q.value = q;
    const gain = c.createGain();
    gain.gain.value = 0;
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    return { src, filter, gain };
  }

  // ---------- One-off sounds ----------

  // The putter meeting the ball: a click on top and a short, woody body under it.
  tock(power) {
    const p = 0.35 + Math.min(1, power) * 0.65;
    this.noiseBurst({ type: "highpass", freq: 2500, gain: 0.16 * p, attack: 0.001, decay: 0.035 });
    this.noiseBurst({ type: "bandpass", freq: 900, q: 3, gain: 0.22 * p, attack: 0.001, decay: 0.08 });
    this.tone(330 + p * 80, 0.09, "sine", 0.12 * p);
  }

  // A ball off a wooden border: a hollow knock.
  knock(power) {
    const p = 0.25 + Math.min(1, power) * 0.75;
    this.noiseBurst({ type: "bandpass", freq: 620 + Math.random() * 120, q: 6, gain: 0.3 * p, attack: 0.001, decay: 0.07 + p * 0.06 });
    this.tone(190, 0.08, "triangle", 0.1 * p);
  }

  // A rubber bumper: a springy boing.
  boing(power) {
    const c = this.ctx, t = c.currentTime;
    const o = c.createOscillator(), g = c.createGain(), wob = c.createOscillator(), wd = c.createGain();
    o.type = "sine";
    o.frequency.setValueAtTime(520, t);
    o.frequency.exponentialRampToValueAtTime(170, t + 0.35);
    wob.frequency.value = 28;
    wd.gain.value = 40;
    wob.connect(wd).connect(o.frequency);
    const v = 0.1 + Math.min(1, power) * 0.12;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(v, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.4);
    o.connect(g).connect(this.master);
    for (const x of [o, wob]) { x.start(t); x.stop(t + 0.45); }
  }

  // Over the cup too fast: the ball clatters round the plastic liner and out.
  rattle() {
    for (let i = 0; i < 4; i++) {
      setTimeout(() => this.ready && this.noiseBurst({ type: "bandpass", freq: 3200 - i * 300, q: 8, gain: 0.12 - i * 0.02, attack: 0.001, decay: 0.03 }), i * 45);
    }
  }

  // In the cup: the drop, a low clunk off the bottom, a little rattle.
  clunk() {
    this.noiseBurst({ type: "bandpass", freq: 2600, q: 7, gain: 0.1, attack: 0.001, decay: 0.03 });
    this.tone(140, 0.18, "sine", 0.22, 0.09);
    this.noiseBurst({ type: "lowpass", freq: 400, gain: 0.2, attack: 0.001, decay: 0.12 });
    setTimeout(() => this.ready && this.noiseBurst({ type: "bandpass", freq: 1900, q: 9, gain: 0.07, attack: 0.001, decay: 0.04 }), 160);
  }

  // A good score: a marimba run, longer for better scores, a big one for a hole in one.
  cheer(underPar, ace) {
    if (ace) {
      this.arpeggio([0, 1, 2, 3, 4, 5, 4, 5], 0.08);
      this.victory();
    } else if (underPar <= -1) this.arpeggio(underPar <= -2 ? [0, 2, 3, 4, 5] : [2, 4, 5], 0.09);
    else if (underPar === 0) this.arpeggio([2, 4], 0.1);
  }

  splash() {
    this.noiseBurst({ type: "lowpass", freq: 2400, freqTo: 300, gain: 0.32, attack: 0.005, decay: 0.55 });
    this.noiseBurst({ type: "bandpass", freq: 900, q: 1.5, gain: 0.12, attack: 0.002, decay: 0.2 });
    this.sweep(600, 180, 0.25, "sine", 0.08); // the bloop as it sinks
  }

  // A ball in a bamboo pipe: a hollow, rising whoomp.
  pipe(amount) {
    this.noiseBurst({ type: "bandpass", freq: 300, freqTo: 900, q: 5, gain: 0.25 * amount, attack: 0.02, decay: 0.4 });
    this.sweep(120, 260, 0.35, "triangle", 0.08 * amount);
  }

  // Marimba notes: a sine with a quick knock of an octave above, fading fast.
  arpeggio(steps, gap) {
    steps.forEach((s, i) => {
      const f = MARIMBA[s % MARIMBA.length];
      this.tone(f, 0.35, "sine", 0.12, i * gap);
      this.tone(f * 4, 0.05, "sine", 0.03, i * gap);
    });
  }

  close() {
    for (const l of [this.roll, this.waves]) {
      try { l?.src.stop(); l?.lfo?.stop(); } catch {}
    }
    this.roll = this.waves = null;
    super.close();
  }
}
