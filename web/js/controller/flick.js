// Flick bowling: swipe up the pad and let go. Pure logic (no DOM), so it's unit-tested.
//   speed  0..1 from how fast the finger was moving over the last part of the swipe
//   curve  -1..1 from how much the swipe turned from its start to its end (+ = hooks right)
//   valid  false for a tap, a short drag or a swipe that wasn't mostly upward
// Distances are measured in pad heights, so a small phone and a tablet feel the same.

const SPEED_WINDOW = 90; // ms before letting go that count for the speed

export class FlickReader {
  constructor({ minLength = 0.25, slow = 0.9, fast = 5, fullTurn = 40, maxPause = 140 } = {}) {
    this.minLength = minLength; // pad heights: shorter swipes aren't a throw
    this.slow = slow; // pad heights a second: this slow (or slower) is the slowest throw
    this.fast = fast; // pad heights a second: this fast is full speed
    this.fullTurn = fullTurn; // degrees the swipe turns for full curve
    this.maxPause = maxPause; // ms: a finger resting this long before letting go throws nothing
    this.points = null;
  }

  get active() {
    return this.points !== null;
  }

  // x, y in pixels (y grows downward, as on screen); size = the pad's height in pixels.
  start(x, y, t, size) {
    this.size = Math.max(1, size);
    this.points = [{ x, y, t }];
  }

  move(x, y, t) {
    if (this.points) this.points.push({ x, y, t });
  }

  // How the swipe is going while the finger is still down (for the drawing): 0..1 of a full throw.
  progress() {
    const p = this.points;
    if (!p || p.length < 2) return 0;
    return Math.max(0, Math.min(1, (p[0].y - p.at(-1).y) / this.size / this.minLength));
  }

  finish(t) {
    const p = this.points ?? [];
    this.points = null;
    const none = { valid: false, speed: 0, curve: 0, length: 0 };
    if (p.length < 3) return none;
    const s = this.size;
    const first = p[0], last = p.at(-1);
    const up = (first.y - last.y) / s, side = (last.x - first.x) / s;
    const length = Math.hypot(up, side);
    // Mostly upward (within about 50° of straight up), long enough, and still moving at the end.
    const valid = up >= this.minLength && up > Math.abs(side) * 0.8 && t - last.t <= this.maxPause;
    if (!valid) return { ...none, length };

    // Speed: distance covered over the last stretch of the swipe, in pad heights a second.
    const from = last.t - SPEED_WINDOW;
    let i = p.length - 1;
    while (i > 0 && p[i - 1].t >= from) i--;
    const a = p[Math.max(0, i - 1)];
    const dt = Math.max(16, last.t - a.t) / 1000;
    const v = Math.hypot(last.x - a.x, last.y - a.y) / s / dt;
    const speed = Math.max(0, Math.min(1, (v - this.slow) / (this.fast - this.slow)));

    // Curve: the direction of the last quarter of the swipe against the first half's.
    const dir = (q0, q1) => Math.atan2(q1.x - q0.x, q0.y - q1.y); // 0 = straight up, + = turning right
    const mid = p[Math.floor((p.length - 1) / 2)];
    const late = p[Math.floor((p.length - 1) * 0.75)];
    let turn = (dir(late, last) - dir(first, mid)) * (180 / Math.PI);
    if (turn > 180) turn -= 360;
    if (turn < -180) turn += 360;
    const curve = Math.max(-1, Math.min(1, turn / this.fullTurn));
    return { valid, speed: 0.15 + speed * 0.85, curve, length };
  }
}
