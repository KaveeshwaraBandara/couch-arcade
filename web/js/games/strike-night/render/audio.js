// Strike Night's sounds, made live with the Web Audio API like Tilt Racers' (nothing to license):
// the ball rumbling down the lane, the crack as it meets the pins, every knock of pin on pin, pin on
// wood and pin on kickback (from the physics, as loud as the hit), the pinsetter, and a fanfare
// for a strike. It reuses GameAudio's engine and building blocks (tone, sweep, noiseBurst).
import { GameAudio } from "../../../render/audio.js";

const MAX_KNOCKS = 7; // per frame: a full rack crashing is dozens of hits in a few frames
const KNOCK_BUDGET = 36; // per second, so a big crash stays a crash instead of mush

// How each pair of things sounds when they knock together (pairs are in alphabetical order):
// the main pitch (Hz), how ringing it is (Q), how long it rings (s), how loud, and a low "body".
const KNOCKS = {
  "ball|pin": { freq: 1150, q: 3, decay: 0.09, gain: 0.55, body: 170 },
  "pin|pin": { freq: 2100, q: 5, decay: 0.07, gain: 0.42, body: 520 },
  "deck|pin": { freq: 760, q: 2.5, decay: 0.08, gain: 0.4, body: 240 },
  "lane|pin": { freq: 760, q: 2.5, decay: 0.08, gain: 0.35, body: 240 },
  "pin|wall": { freq: 520, q: 2, decay: 0.16, gain: 0.45, body: 140 },
  "gutter|pin": { freq: 900, q: 6, decay: 0.12, gain: 0.3, body: 300 },
  "pin|pit": { freq: 300, q: 1, decay: 0.12, gain: 0.25, body: 0 },
  "ball|wall": { freq: 260, q: 1.5, decay: 0.2, gain: 0.55, body: 90 },
  "ball|lane": { freq: 220, q: 1, decay: 0.12, gain: 0.35, body: 80 },
  "ball|deck": { freq: 220, q: 1, decay: 0.12, gain: 0.35, body: 80 },
};

export class BowlingAudio extends GameAudio {
  constructor() {
    super();
    this.rumble = null;
    this.knocks = []; // when recent knocks played (ctx seconds), for the budget
  }

  // Called every frame with the game and the events since the last frame.
  update(game, events = []) {
    if (!this.ready) return;
    this.updateRumble(game);
    const pins = events.filter((ev) => ev.kind === "pin");
    if (pins.length > 2) this.crash(pins);
    // The loudest knocks first, so the budget keeps the ones you'd hear.
    const clacks = events.filter((ev) => ev.kind === "clack").sort((a, b) => b.power - a.power);
    clacks.slice(0, MAX_KNOCKS).forEach((ev, i) => this.knock(ev, i * 0.004));
    for (const ev of events) {
      if (ev.kind === "release") this.noiseBurst({ type: "lowpass", freq: 260, gain: 0.5, attack: 0.004, decay: 0.25 });
      else if (ev.kind === "impact") this.impact(ev.power);
      else if (ev.kind === "gutter") this.noiseBurst({ type: "bandpass", freq: 640, q: 4, gain: 0.35, attack: 0.003, decay: 0.3 });
      else if (ev.kind === "pit") this.noiseBurst({ type: "lowpass", freq: 180, gain: 0.7, attack: 0.01, decay: 0.45 });
      else if (ev.kind === "rack") this.pinsetter(ev.fresh);
      else if (ev.kind === "turn") this.join();
      else if (ev.kind === "result") this.result(ev);
      else if (ev.kind === "gameOver") this.victory();
    }
  }

  // Words for the sounds this frame, for captions (render/captions.js). Works with the sound off.
  cues(game, events = []) {
    const out = [];
    const pins = events.filter((ev) => ev.kind === "pin").length;
    if (pins) out.push(pins > 1 ? `Pins crash (${pins})` : "Pin clatter");
    for (const ev of events) {
      if (ev.kind === "release") out.push("Ball rumbles down the lane");
      else if (ev.kind === "impact") out.push(ev.power > 0.5 ? "Ball smashes into the pins" : "Ball knocks into the pins");
      else if (ev.kind === "gutter") out.push("Gutter clunk");
      else if (ev.kind === "rack") out.push(ev.fresh ? "Pinsetter sets a new rack" : "Pinsetter sweeps the deck");
      else if (ev.kind === "turn") out.push(`Ding: ${game.players.get(ev.pid)?.name ?? "next"}'s turn`);
      else if (ev.kind === "result" && ev.mark === "X") out.push("Strike fanfare");
      else if (ev.kind === "result" && ev.mark === "/") out.push("Spare chime");
      else if (ev.kind === "result" && ev.pins === 0) out.push("Sad slide down");
      else if (ev.kind === "gameOver") out.push("Victory fanfare");
    }
    return out;
  }

  // A low rumble while the ball rolls: deeper and louder the faster it goes, hollow in a gutter.
  updateRumble(game) {
    const b = game.ball;
    const rolling = game.phase === "rolling" && b && !b.gone;
    if (rolling && !this.rumble) this.rumble = this.startRumble();
    if (!this.rumble) return;
    const t = this.ctx.currentTime;
    if (!rolling) {
      this.rumble.gain.gain.setTargetAtTime(0, t, 0.08);
      const r = this.rumble;
      setTimeout(() => { r.src.stop(); r.wobble.stop(); }, 400);
      this.rumble = null;
      return;
    }
    const fast = Math.min(1, (b.speed ?? 700) / 900);
    this.rumble.filter.frequency.setTargetAtTime(b.gutter ? 420 : 95 + fast * 80, t, 0.05);
    this.rumble.gain.gain.setTargetAtTime(b.gutter ? 0.18 : 0.16 + fast * 0.2, t, 0.1);
    this.rumble.wobble.frequency.setTargetAtTime(4 + fast * 7, t, 0.1); // the ball turning over
  }

  startRumble() {
    const c = this.ctx;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    src.loop = true;
    const filter = c.createBiquadFilter();
    filter.type = "lowpass";
    filter.Q.value = 3;
    const gain = c.createGain();
    gain.gain.value = 0;
    // A slow wobble in the rumble's loudness, like the ball rolling over its finger holes.
    const wobble = c.createOscillator();
    wobble.frequency.value = 6;
    const depth = c.createGain();
    depth.gain.value = 0.25;
    const swell = c.createGain();
    swell.gain.value = 1;
    wobble.connect(depth).connect(swell.gain);
    src.connect(filter).connect(swell).connect(gain).connect(this.master);
    src.start();
    wobble.start();
    return { src, filter, gain, wobble };
  }

  // The ball meeting the rack: a sharp crack over a deep thump, as hard as it hit.
  impact(power) {
    const p = 0.35 + power * 0.65;
    this.noiseBurst({ type: "highpass", freq: 1400, gain: 0.55 * p, attack: 0.001, decay: 0.09 + p * 0.08 });
    this.noiseBurst({ type: "bandpass", freq: 900, q: 1.5, gain: 0.5 * p, attack: 0.002, decay: 0.16 });
    this.sweep(150, 55, 0.28, "sine", 0.45 * p);
  }

  // One knock between two things (a "clack" from the physics), tuned to what hit what.
  knock(ev, delay = 0) {
    const kind = KNOCKS[`${ev.a}|${ev.b}`];
    if (!kind) return;
    const c = this.ctx, now = c.currentTime;
    this.knocks = this.knocks.filter((t) => now - t < 1);
    if (this.knocks.length >= KNOCK_BUDGET) return;
    this.knocks.push(now);
    // Every pin rings a little differently; harder hits are louder and a touch brighter.
    const freq = kind.freq * (0.88 + Math.random() * 0.24) * (1 + ev.power * 0.15);
    const gain = kind.gain * (0.25 + ev.power * 0.75);
    this.ring(freq, kind.q, gain, kind.decay * (0.8 + ev.power * 0.5), delay);
    if (kind.body) this.tone(kind.body * (0.9 + Math.random() * 0.2), kind.decay * 0.9, "triangle", gain * 0.35, delay);
  }

  // Lots of pins going down at once: a wash of wooden clatter under the single knocks.
  crash(pins) {
    const power = Math.min(1, pins.reduce((s, ev) => s + ev.power, 0) / 3 + pins.length * 0.06);
    this.noiseBurst({ type: "bandpass", freq: 2400, freqTo: 1200, q: 0.8, gain: 0.2 + power * 0.35, attack: 0.004, decay: 0.3 + power * 0.4 });
  }

  // The pinsetter: the sweep bar's clunk, a motor's whirr, and (for a new rack) the pins set down.
  pinsetter(fresh) {
    const c = this.ctx, t = c.currentTime;
    this.noiseBurst({ type: "lowpass", freq: 320, gain: 0.25, attack: 0.005, decay: 0.2 });
    const o = c.createOscillator(), f = c.createBiquadFilter(), g = c.createGain();
    o.type = "sawtooth";
    o.frequency.setValueAtTime(48, t);
    o.frequency.linearRampToValueAtTime(62, t + 0.6);
    o.frequency.linearRampToValueAtTime(44, t + 1.9);
    f.type = "lowpass";
    f.frequency.value = 260;
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(0.07, t + 0.25);
    g.gain.setValueAtTime(0.07, t + 1.6);
    g.gain.exponentialRampToValueAtTime(0.0001, t + 2.1);
    o.connect(f).connect(g).connect(this.master);
    o.start(t);
    o.stop(t + 2.2);
    if (fresh) for (let i = 0; i < 3; i++) this.ring(820 + i * 90, 2.5, 0.12, 0.06, 1.05 + i * 0.05);
  }

  // A short ringing knock: noise through a narrow band, like wood or a pin's plastic coat.
  ring(freq, q, gain, decay, delay = 0) {
    const c = this.ctx, t = c.currentTime + delay;
    const src = c.createBufferSource();
    src.buffer = this.noise;
    const f = c.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = freq;
    f.Q.value = q;
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.001, gain), t + 0.0015);
    g.gain.exponentialRampToValueAtTime(0.0001, t + decay);
    src.connect(f).connect(g).connect(this.master);
    // Start somewhere different in the noise each time, so no two knocks are identical.
    src.start(t, Math.random() * 0.8);
    src.stop(t + decay + 0.05);
  }

  result(ev) {
    if (ev.mark === "X") this.victory();
    else if (ev.mark === "/") this.chime();
    else if (ev.pins === 0) this.sweep(392, 196, 0.6, "sawtooth", 0.05); // a sad slide down
  }

  close() {
    this.rumble?.src.stop();
    this.rumble?.wobble.stop();
    this.rumble = null;
    super.close();
  }
}
