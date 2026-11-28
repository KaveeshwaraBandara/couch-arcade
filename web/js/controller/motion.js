// Motion sensors for the phone controller.
//   tilt   how far the phone is turned like a wheel (deviceorientation) — see steering.js
//   swing  how hard the arm swung (devicemotion acceleration), for bowling-style throws
//   twist  how much the wrist turned during a swing (devicemotion rotationRate)
// SwingDetector is pure logic (no DOM), so it's unit-tested with sample sensor data.

export { wheelAngle } from "./steering.js";

const G = 9.81;

// Turns a devicemotion event into a plain sample: { t, a: [x, y, z] m/s² without gravity, r: [alpha, beta, gamma] °/s }.
// Phones that only report acceleration *including* gravity get it removed by a slow running
// average (`gravity`, updated in place), which is good enough for spotting a swing.
export function motionSample(e, gravity = [0, 0, 0], t = performance.now()) {
  const r = e.rotationRate ? [e.rotationRate.alpha ?? 0, e.rotationRate.beta ?? 0, e.rotationRate.gamma ?? 0] : [0, 0, 0];
  const lin = e.acceleration;
  if (lin && lin.x != null) return { t, a: [lin.x, lin.y ?? 0, lin.z ?? 0], r };
  const g = e.accelerationIncludingGravity ?? { x: 0, y: 0, z: 0 };
  const raw = [g.x ?? 0, g.y ?? 0, g.z ?? 0];
  for (let i = 0; i < 3; i++) gravity[i] += (raw[i] - gravity[i]) * 0.05;
  return { t, a: raw.map((v, i) => v - gravity[i]), r };
}

// Measures one swing: call start() when the player presses the pad, add() for every sensor sample
// while they hold it and swing, and finish() when they let go.
//   speed  0..1 from the hardest moment of the swing (the peak acceleration)
//   curve  -1..1 from the wrist twist just before letting go (+ = hooks right)
//   valid  false if it wasn't really a swing (phone barely moved)
export class SwingDetector {
  constructor({ minPeak = 4, maxPeak = 25, twistWindow = 300, fullTwist = 60, minDuration = 120 } = {}) {
    this.minPeak = minPeak; // m/s² below this isn't a swing
    this.maxPeak = maxPeak; // m/s² at or above this is full speed
    this.twistWindow = twistWindow; // ms before release that count for the twist
    this.fullTwist = fullTwist; // degrees of twist for full curve
    this.minDuration = minDuration;
    this.samples = null;
  }

  start(t) {
    this.samples = [];
    this.mags = [];
    this.livePeak = 0;
    this.startedAt = t;
  }

  get active() {
    return this.samples !== null;
  }

  add(sample) {
    if (!this.samples) return;
    this.samples.push(sample);
    // Keep the swing's strength so far up to date (smoothed like finish() does) for the live gauge.
    const m = this.mags;
    m.push(Math.hypot(...sample.a));
    const n = m.length;
    this.livePeak = Math.max(this.livePeak, n < 3 ? m[n - 1] : (m[n - 3] + m[n - 2] + m[n - 1]) / 3);
  }

  // How hard the swing is so far, 0..1 (what speed it would give if let go now).
  level() {
    if (!this.samples) return 0;
    return Math.max(0, Math.min(1, (this.livePeak - this.minPeak) / (this.maxPeak - this.minPeak)));
  }

  finish(t) {
    const samples = this.samples ?? [];
    this.samples = null;
    const duration = t - (this.startedAt ?? t);
    // Peak acceleration, smoothed over three readings so one noisy spike doesn't count.
    const mags = samples.map((s) => Math.hypot(...s.a));
    let peak = 0;
    for (let i = 1; i < mags.length - 1; i++) peak = Math.max(peak, (mags[i - 1] + mags[i] + mags[i + 1]) / 3);
    if (mags.length && mags.length < 3) peak = Math.max(...mags);
    // Twist: add up the turn around the phone's long axis (rotationRate gamma) just before release.
    let twist = 0;
    const from = t - this.twistWindow;
    for (let i = 1; i < samples.length; i++) {
      const s = samples[i];
      if (s.t < from) continue;
      twist += s.r[2] * ((s.t - samples[i - 1].t) / 1000);
    }
    const valid = peak >= this.minPeak && duration >= this.minDuration;
    const speed = Math.max(0, Math.min(1, (peak - this.minPeak) / (this.maxPeak - this.minPeak)));
    const curve = Math.max(-1, Math.min(1, twist / this.fullTwist));
    return { valid, speed: valid ? 0.15 + speed * 0.85 : 0, curve: valid ? curve : 0, peak, twist, duration };
  }
}

// Asks for motion sensor access where the browser needs a tap first (iPhone, newer Chrome).
// Both requests start in the same tap, as iOS requires. Returns "granted", "denied" or "not-needed".
export async function askMotionPermission() {
  const asks = [window.DeviceOrientationEvent, window.DeviceMotionEvent]
    .filter((E) => E && typeof E.requestPermission === "function")
    .map((E) => E.requestPermission().catch(() => "denied"));
  if (!asks.length) return "not-needed";
  const results = await Promise.all(asks);
  return results.every((r) => r === "granted") ? "granted" : "denied";
}

// The screen's rotation in degrees (0, 90, 180, 270).
export function screenAngle() {
  if (screen.orientation && typeof screen.orientation.angle === "number") return screen.orientation.angle;
  if (typeof window.orientation === "number") return window.orientation;
  return 0;
}

export { G };
