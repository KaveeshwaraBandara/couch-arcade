// Strike Night's sounds, made live with the Web Audio API like Tilt Racers' (nothing to license):
// the ball rumbling down the lane, pins clattering, and a fanfare for a strike.
// It reuses GameAudio's engine and building blocks (tone, sweep, noiseBurst).
import { GameAudio } from "../../../render/audio.js";

export class BowlingAudio extends GameAudio {
  constructor() {
    super();
    this.rumble = null;
  }

  // Called every frame with the game and the events since the last frame.
  update(game, events = []) {
    if (!this.ready) return;
    this.updateRumble(game);
    const pins = events.filter((ev) => ev.kind === "pin");
    if (pins.length) this.clatter(pins);
    for (const ev of events) {
      if (ev.kind === "release") this.noiseBurst({ type: "lowpass", freq: 260, gain: 0.5, attack: 0.004, decay: 0.25 });
      else if (ev.kind === "gutter") this.sweep(330, 140, 0.45, "triangle", 0.08);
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
      else if (ev.kind === "gutter") out.push("Gutter clunk");
      else if (ev.kind === "turn") out.push(`Ding: ${game.players.get(ev.pid)?.name ?? "next"}'s turn`);
      else if (ev.kind === "result" && ev.mark === "X") out.push("Strike fanfare");
      else if (ev.kind === "result" && ev.mark === "/") out.push("Spare chime");
      else if (ev.kind === "result" && ev.pins === 0) out.push("Sad slide down");
      else if (ev.kind === "gameOver") out.push("Victory fanfare");
    }
    return out;
  }

  // A low rumble while the ball rolls: louder and brighter the faster it goes; hollow in a gutter.
  updateRumble(game) {
    const b = game.ball;
    const rolling = game.phase === "rolling" && b && !b.gone;
    if (rolling && !this.rumble) this.rumble = this.startRumble();
    if (!this.rumble) return;
    const t = this.ctx.currentTime;
    if (!rolling) {
      this.rumble.gain.gain.setTargetAtTime(0, t, 0.08);
      const r = this.rumble;
      setTimeout(() => r.src.stop(), 400);
      this.rumble = null;
      return;
    }
    this.rumble.filter.frequency.setTargetAtTime(b.gutter ? 420 : 140, t, 0.05);
    this.rumble.gain.gain.setTargetAtTime(b.gutter ? 0.18 : 0.32, t, 0.1);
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
    src.connect(filter).connect(gain).connect(this.master);
    src.start();
    return { src, filter, gain };
  }

  // Wooden "tok"s, one per pin (up to a handful), over a crash that grows with how many fell.
  clatter(pins) {
    const power = Math.min(1, pins.reduce((s, ev) => s + ev.power, 0) / 2 + pins.length * 0.08);
    this.noiseBurst({ type: "highpass", freq: 1800, gain: 0.25 + power * 0.45, attack: 0.002, decay: 0.18 + power * 0.25 });
    pins.slice(0, 5).forEach((ev, i) => this.tone(900 + ((ev.n * 137) % 600), 0.07, "triangle", 0.12, i * 0.025));
  }

  result(ev) {
    if (ev.mark === "X") this.victory();
    else if (ev.mark === "/") this.chime();
    else if (ev.pins === 0) this.sweep(392, 196, 0.6, "sawtooth", 0.05); // a sad slide down
  }

  close() {
    this.rumble?.src.stop();
    this.rumble = null;
    super.close();
  }
}
