// Saucer Sumo's sounds, made live with the Web Audio API (nothing to license): each saucer's hover
// hum (higher the faster it goes), metal-on-metal bumps as hard as the hit, the dash whoosh, tiles
// cracking and dropping away, a falling whistle, a knock-out sting, the countdown and the fanfares.
// It reuses GameAudio's engine and building blocks (tone, sweep, noiseBurst).
import { GameAudio } from "../../../render/audio.js";

const MAX_HUMS = 8;
const TILE_SOUNDS = 6; // per second at most: a ring crumbling is dozens of tiles in two seconds

export class SumoAudio extends GameAudio {
  constructor() {
    super();
    this.hums = new Map(); // pid → { osc, sub, filter, gain, wobble }
    this.tileSounds = []; // when recent crack/drop sounds played (ctx seconds)
  }

  // Called every frame with the game and the events since the last frame.
  update(game, events = []) {
    if (!this.ready) return;
    this.updateHums(game);
    // A pile-up is several bumps in one frame: play the hardest one.
    const bumps = events.filter((ev) => ev.kind === "bump");
    if (bumps.length) this.clang(Math.max(...bumps.map((ev) => ev.power)));
    let cracks = 0, drops = 0;
    for (const ev of events) {
      if (ev.kind === "count") this.tone(440, 0.18, "square", 0.12);
      else if (ev.kind === "go") { this.tone(880, 0.45, "square", 0.14); this.whoosh(0.6); }
      else if (ev.kind === "dash") this.whoosh(1);
      else if (ev.kind === "crack") cracks++;
      else if (ev.kind === "drop") drops++;
      else if (ev.kind === "fall") this.whistle();
      else if (ev.kind === "out" && ev.by) this.sting();
      else if (ev.kind === "roundOver") ev.pid ? this.chime() : this.sweep(392, 196, 0.6, "sawtooth", 0.05);
      else if (ev.kind === "gameOver") this.victory();
    }
    if (cracks && this.tileBudget()) this.crack(Math.min(1, cracks / 3));
    if (drops && this.tileBudget()) this.drop(Math.min(1, drops / 3));
  }

  // Words for the sounds this frame, for captions (render/captions.js). Works with the sound off.
  cues(game, events = []) {
    const out = [];
    const name = (pid) => game.players?.get(pid)?.name ?? "someone";
    const bumps = events.filter((ev) => ev.kind === "bump");
    if (bumps.length) {
      const hard = bumps.reduce((a, b) => (b.power > a.power ? b : a));
      out.push(`${hard.power > 0.55 ? "Big clang" : "Bump"}: ${name(hard.a)} and ${name(hard.b)}`);
    }
    if (events.some((ev) => ev.kind === "crack")) out.push("Tiles crack at the edge");
    if (events.some((ev) => ev.kind === "drop")) out.push("Tiles crumble away");
    for (const ev of events) {
      if (ev.kind === "count") out.push(`Beep ${ev.n}`);
      else if (ev.kind === "go") out.push("GO horn");
      else if (ev.kind === "dash") out.push(`Dash whoosh: ${name(ev.pid)}`);
      else if (ev.kind === "fall") out.push(`Falling whistle: ${name(ev.pid)}`);
      else if (ev.kind === "out" && ev.by) out.push(`Knock-out sting: ${name(ev.by)} knocked out ${name(ev.pid)}`);
      else if (ev.kind === "roundOver") out.push(ev.pid ? `Round win chime: ${name(ev.pid)}` : "Draw: sad slide down");
      else if (ev.kind === "gameOver") out.push(`Victory fanfare: ${name(ev.pid)}`);
    }
    return out;
  }

  // ---------- Hover hums: one per saucer on the floor ----------
  updateHums(game) {
    const on = game.phase === "countdown" || game.phase === "fight" || game.phase === "roundOver";
    const saucers = on ? (game.saucers ?? []).filter((s) => s.alive && !s.falling).slice(0, MAX_HUMS) : [];
    const live = new Set(saucers.map((s) => s.pid));
    for (const [pid, h] of this.hums) {
      if (!live.has(pid)) { this.stopHum(h); this.hums.delete(pid); }
    }
    // Many saucers at once each get quieter, so the room stays about as loud.
    const each = saucers.length ? 0.07 / Math.sqrt(saucers.length) : 0;
    const t = this.ctx.currentTime;
    saucers.forEach((s, i) => {
      let h = this.hums.get(s.pid);
      // Every saucer hums at its own pitch, so two of them beat against each other like engines.
      if (!h) this.hums.set(s.pid, (h = this.startHum(70 + i * 7)));
      const speed = Math.min(1, Math.hypot(s.vx, s.vz) / 9);
      const f = h.base * (1 + speed * 0.9) * (s.dashT > 0 ? 1.35 : 1) * (s.bracing ? 0.8 : 1);
      h.osc.frequency.setTargetAtTime(f, t, 0.05);
      h.sub.frequency.setTargetAtTime(f * 0.5, t, 0.05);
      h.filter.frequency.setTargetAtTime(280 + speed * 900 + (s.dashT > 0 ? 700 : 0), t, 0.06);
      h.wobble.frequency.setTargetAtTime(5 + speed * 8, t, 0.1);
      h.gain.gain.setTargetAtTime(each * (0.6 + speed * 0.6) * (s.bracing ? 1.3 : 1), t, 0.08);
    });
  }

  startHum(base) {
    const c = this.ctx;
    const osc = c.createOscillator();
    osc.type = "triangle";
    const sub = c.createOscillator();
    sub.type = "sine";
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 4;
    const gain = c.createGain();
    gain.gain.value = 0;
    // A slow tremble in the loudness: the hover field throbbing.
    const wobble = c.createOscillator();
    const depth = c.createGain();
    depth.gain.value = 0.3;
    const swell = c.createGain();
    swell.gain.value = 1;
    wobble.connect(depth).connect(swell.gain);
    osc.connect(filter);
    sub.connect(filter);
    filter.connect(swell).connect(gain).connect(this.master);
    for (const o of [osc, sub, wobble]) o.start();
    return { base, osc, sub, filter, gain, wobble };
  }

  stopHum(h) {
    const t = this.ctx.currentTime;
    h.gain.gain.setTargetAtTime(0, t, 0.08);
    for (const o of [h.osc, h.sub, h.wobble]) o.stop(t + 0.5);
  }

  // ---------- One-off sounds ----------

  // Two saucers' bumpers meeting: a thud, plus a metal clang that rings longer on a hard hit.
  clang(power) {
    const p = 0.3 + power * 0.7;
    this.bump(p);
    const ring = (freq, q, gain, decay) => {
      const c = this.ctx, t = c.currentTime;
      const src = c.createBufferSource();
      src.buffer = this.noise;
      const f = c.createBiquadFilter();
      f.type = "bandpass";
      f.frequency.value = freq;
      f.Q.value = q;
      const g = c.createGain();
      g.gain.setValueAtTime(0.0001, t);
      g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t + 0.002);
      g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
      src.connect(f).connect(g).connect(this.master);
      src.start(t, Math.random() * 0.8);
      src.stop(t + decay + 0.05);
    };
    const pitch = 0.9 + Math.random() * 0.2;
    ring(1350 * pitch, 14, 0.18 * p, 0.12 + p * 0.35);
    ring(2230 * pitch, 18, 0.1 * p, 0.08 + p * 0.25);
  }

  // A dash (or the GO): air rushing past.
  whoosh(amount) {
    this.noiseBurst({ type: "bandpass", freq: 400, freqTo: 2400, q: 1.1, gain: 0.32 * amount, attack: 0.03, decay: 0.32 });
    this.sweep(160, 420, 0.3, "sawtooth", 0.04 * amount);
  }

  tileBudget() {
    const now = this.ctx.currentTime;
    this.tileSounds = this.tileSounds.filter((t) => now - t < 1);
    if (this.tileSounds.length >= TILE_SOUNDS) return false;
    this.tileSounds.push(now);
    return true;
  }

  // A tile starting to give way: a dry crackle and a low groan.
  crack(amount) {
    this.noiseBurst({ type: "highpass", freq: 1800, gain: 0.12 + amount * 0.12, attack: 0.002, decay: 0.12 });
    this.noiseBurst({ type: "bandpass", freq: 520, q: 2, gain: 0.1 + amount * 0.1, attack: 0.01, decay: 0.35 });
    this.sweep(95, 60, 0.4, "sawtooth", 0.035);
  }

  // A tile falling away: a deep rumble that fades as it drops.
  drop(amount) {
    this.noiseBurst({ type: "lowpass", freq: 260, freqTo: 90, gain: 0.25 + amount * 0.25, attack: 0.01, decay: 0.7 });
  }

  // Going over the edge: the classic falling whistle, then a far-off whump.
  whistle() {
    this.sweep(1100, 260, 1.0, "sine", 0.08);
    const c = this.ctx, t = c.currentTime + 1.05;
    const o = c.createOscillator(), g = c.createGain();
    o.frequency.setValueAtTime(90, t);
    o.frequency.exponentialRampToValueAtTime(38, t + 0.3);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.18, t + 0.01);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 0.35);
    o.connect(g).connect(this.master); // the whump, far below
    o.start(t);
    o.stop(t + 0.4);
  }

  // Someone gets the credit for a knock-out: a bright two-note sting.
  sting() {
    this.tone(988, 0.1, "square", 0.07);
    this.tone(1319, 0.2, "square", 0.07, 0.08);
  }

  close() {
    for (const h of this.hums.values()) this.stopHum(h);
    this.hums.clear();
    super.close();
  }
}
