// Scribble Rush's sounds, made live with the Web Audio API (nothing to license): the scratch of
// the felt-tip on paper while the drawer draws (louder the faster the pen moves), a soft pop for
// each guess, a bright two-note chime when someone gets it, a buzz for "close!", the clock ticking
// through the last ten seconds, and a xylophone sting for each word revealed. It reuses GameAudio's
// engine and building blocks.
import { GameAudio } from "../../../render/audio.js";

const XYLO = [659.25, 783.99, 880, 987.77, 1174.66, 1318.51]; // E pentatonic-ish, bright and friendly

export class ScribbleAudio extends GameAudio {
  constructor() {
    super();
    this.scratch = null;
    this.lastPoints = 0;
    this.lastTick = -1;
  }

  update(game, events = [], dt = 1 / 60) {
    if (!this.ready) return;
    this.updateScratch(game, dt);
    this.updateTicks(game);
    for (const ev of events) {
      if (ev.kind === "right") this.gotIt(ev.nth ?? 0);
      else if (ev.kind === "close") this.close2();
      else if (ev.kind === "guess") this.pop();
      else if (ev.kind === "pick") this.xylo([0, 2, 4], 0.09);
      else if (ev.kind === "draw") this.xylo([4, 5], 0.08);
      else if (ev.kind === "hint") this.tone(1568, 0.12, "sine", 0.06);
      else if (ev.kind === "reveal") ev.got ? this.xylo(ev.got === ev.of ? [0, 2, 4, 5, 4, 5] : [0, 3, 4], 0.1) : this.sweep(392, 196, 0.6, "triangle", 0.1);
      else if (ev.kind === "gameOver") this.victory();
    }
  }

  // Words for the sounds this frame, for captions (render/captions.js). Works with the sound off.
  cues(game, events = []) {
    const out = [];
    const name = (pid) => game.players?.get(pid)?.name ?? "someone";
    for (const ev of events) {
      if (ev.kind === "right") out.push(`Chime: ${name(ev.pid)} got it`);
      else if (ev.kind === "close") out.push(`Buzz: ${name(ev.pid)} is close`);
      else if (ev.kind === "pick") out.push(`Xylophone: ${name(ev.pid)} is choosing a word`);
      else if (ev.kind === "draw") out.push(`Xylophone: ${name(ev.pid)} starts drawing`);
      else if (ev.kind === "hint") out.push("Ping: a letter of the word is showing");
      else if (ev.kind === "reveal") out.push(ev.got ? `Xylophone: the word was ${ev.word}` : `Sad slide: nobody got ${ev.word}`);
      else if (ev.kind === "gameOver") out.push(`Victory fanfare: ${name(ev.pid)}`);
    }
    const left = this.secondsLeft(game);
    if (left != null && left <= 10 && left > 0 && left !== this.lastCued) {
      this.lastCued = left;
      if (left === 10) out.push("Ticking: ten seconds left");
    }
    return out;
  }

  secondsLeft(game) {
    if (game.phase !== "draw" || !game.settings?.time) return null;
    return Math.ceil(game.settings.time - game.timer);
  }

  // The felt-tip: a band of noise that follows the pen's speed.
  updateScratch(game, dt) {
    const d = game.drawing;
    let points = 0;
    for (const op of d?.ops ?? []) if (op.k === "line") points += op.p.length / 2;
    const speed = dt > 0 ? Math.max(0, points - this.lastPoints) / dt : 0; // points a second
    this.lastPoints = points;
    if (!this.scratch) this.scratch = this.loop("bandpass", 2600, 1.4);
    const level = game.phase === "draw" ? Math.min(1, speed / 60) : 0;
    const t = this.ctx.currentTime;
    this.scratch.gain.gain.setTargetAtTime(level * 0.09, t, 0.05);
    this.scratch.filter.frequency.setTargetAtTime(1800 + level * 2200, t, 0.08);
  }

  updateTicks(game) {
    const left = this.secondsLeft(game);
    if (left == null || left > 10 || left <= 0 || left === this.lastTick) return;
    this.lastTick = left;
    this.noiseBurst({ type: "bandpass", freq: left % 2 ? 2400 : 1900, q: 9, gain: 0.08 + (10 - left) * 0.006, attack: 0.001, decay: 0.04 });
  }

  gotIt(nth) {
    const lift = Math.max(0, 2 - nth);
    this.tone(XYLO[2 + lift] ?? XYLO[2], 0.18, "triangle", 0.14);
    this.tone((XYLO[4 + lift] ?? XYLO[5]) * 1, 0.32, "triangle", 0.14, 0.1);
  }

  close2() {
    this.tone(220, 0.16, "square", 0.04);
    this.tone(233, 0.16, "square", 0.04, 0.02);
  }

  pop() {
    this.noiseBurst({ type: "bandpass", freq: 1200, q: 4, gain: 0.05, attack: 0.002, decay: 0.05 });
  }

  // Xylophone notes: a sine with a hard, quick overtone.
  xylo(steps, gap) {
    steps.forEach((s, i) => {
      const f = XYLO[s % XYLO.length];
      this.tone(f, 0.3, "sine", 0.12, i * gap);
      this.tone(f * 3, 0.04, "sine", 0.04, i * gap);
    });
  }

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

  close() {
    try { this.scratch?.src.stop(); } catch {}
    this.scratch = null;
    super.close();
  }
}
