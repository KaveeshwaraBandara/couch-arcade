// Putting with the phone itself as the putter, and the two touch ways to putt. Pure logic (no DOM),
// so it's unit-tested with made-up sensor and finger data.
//
//   PuttStroke  hold the PUTT pad, take the phone back and swing it through, like a putter. It
//               reads the gyroscope (rotationRate, degrees a second): a stroke is a turn one way (the
//               backswing), a stop at the top, then a turn back the other way (the swing through).
//               The putt goes at the moment the swing through is fastest (where a putter meets the
//               ball), its power from that speed. However the phone is held, the axis it turns
//               about most is the one that counts.
//   PullBack    press the pad, drag down (back, towards you) and let go: the further, the harder.
//   powerMeter  hold the pad while a bar sweeps up and down; let go to putt with what it shows.

const AXES = 3;

export class PuttStroke {
  constructor({ minBack = 30, minBackAngle = 6, minSpeed = 40, fullSpeed = 560, smooth = 3 } = {}) {
    this.minBack = minBack; // °/s: slower than this isn't a backswing yet (hands are never still)
    this.minBackAngle = minBackAngle; // degrees: a backswing turns at least this far
    this.minSpeed = minSpeed; // °/s: the gentlest swing through that putts
    this.fullSpeed = fullSpeed; // °/s: this fast (or faster) is a full-power putt
    this.smooth = smooth; // readings averaged, so one jumpy reading can't fire a putt
    this.reset();
  }

  reset() {
    this.phase = "idle"; // idle → back (taking it back) → through (swinging through) → done
    this.turned = new Array(AXES).fill(0); // how far it has turned about each axis (degrees)
    this.recent = [];
    this.axis = -1;
    this.backSign = 0;
    this.backAngle = 0;
    this.peak = 0;
    this.speed = 0;
    this.last = null;
  }

  get active() {
    return this.phase === "back" || this.phase === "through";
  }

  start(t) {
    this.reset();
    this.phase = "back";
    this.startedAt = t;
  }

  cancel() {
    this.reset();
  }

  // How hard the swing through is going right now, 0..1 (what the putt would be).
  level() {
    return this.phase === "through" ? this.powerOf(Math.max(this.peak, this.speed)) : 0;
  }

  powerOf(speed) {
    const k = Math.max(0, Math.min(1, (speed - this.minSpeed) / (this.fullSpeed - this.minSpeed)));
    return 0.02 + 0.98 * k;
  }

  // One gyroscope reading: { t (ms), r: [alpha, beta, gamma] °/s }. Returns { power } at the moment
  // the putt should go, otherwise null.
  add({ t, r }) {
    if (!this.active || !r) return null;
    const dt = this.last == null ? 0 : Math.min(0.1, Math.max(0, (t - this.last) / 1000));
    this.last = t;
    for (let i = 0; i < AXES; i++) this.turned[i] += Math.abs(r[i] ?? 0) * dt;
    // The axis it has turned about most so far.
    let axis = 0;
    for (let i = 1; i < AXES; i++) if (this.turned[i] > this.turned[axis]) axis = i;
    if (this.phase === "back") this.axis = axis;
    this.recent.push(r[this.axis < 0 ? axis : this.axis] ?? 0);
    if (this.recent.length > this.smooth) this.recent.shift();
    const rate = this.recent.reduce((a, b) => a + b, 0) / this.recent.length;

    if (this.phase === "back") {
      if (!this.backSign) {
        if (Math.abs(rate) >= this.minBack) { this.backSign = Math.sign(rate); this.backAngle = 0; }
        return null;
      }
      const along = this.backSign * rate;
      if (along > 0) this.backAngle += along * dt;
      else if (-along >= this.minSpeed) {
        // Turning the other way now, quickly enough to be a swing. After a real backswing that's
        // the swing through; after only a twitch, this is the backswing.
        if (this.backAngle >= this.minBackAngle) {
          this.phase = "through";
          this.peak = 0;
        } else {
          this.backSign = -this.backSign;
          this.backAngle = 0;
        }
      }
      return null;
    }
    this.speed = Math.max(0, -this.backSign * rate);
    if (this.speed >= this.peak) {
      this.peak = this.speed;
      return null;
    }
    // Past the fastest point: that was the moment of impact.
    if (this.speed < this.peak * 0.85) {
      const power = this.powerOf(this.peak);
      this.phase = "done";
      return { power };
    }
    return null;
  }
}

// Pull back: distances are in pad heights, so a small phone and a tablet feel the same.
export class PullBack {
  constructor({ full = 0.7, dead = 0.05 } = {}) {
    this.full = full; // pad heights of drag for full power
    this.dead = dead; // shorter than this is nothing (let go where you started to cancel)
    this.from = null;
    this.now = null;
  }

  get active() {
    return this.from !== null;
  }

  start(x, y, size) {
    this.size = Math.max(1, size);
    this.from = { x, y };
    this.now = { x, y };
  }

  move(x, y) {
    if (this.from) this.now = { x, y };
  }

  // How far back it's pulled, 0..1 (only the downward part of the drag counts).
  level() {
    if (!this.from) return 0;
    const back = (this.now.y - this.from.y) / this.size;
    if (back < this.dead) return 0;
    return Math.min(1, (back - this.dead) / (this.full - this.dead));
  }

  // Let go: { power } or null if it wasn't pulled back.
  finish() {
    const k = this.level();
    this.from = this.now = null;
    return k > 0 ? { power: 0.02 + 0.98 * k } : null;
  }

  cancel() {
    this.from = this.now = null;
  }
}

// The power meter's value `ms` after the pad was pressed: up and down once every `period` ms.
export function powerMeter(ms, period = 1600) {
  const phase = (ms % period) / period;
  return phase < 0.5 ? phase * 2 : 2 - phase * 2;
}
