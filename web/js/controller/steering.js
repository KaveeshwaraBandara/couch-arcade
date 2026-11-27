// Steering maths for the phone controller. Pure functions (no DOM), so they're unit-tested in Node.

// How far the phone is turned like a steering wheel, in degrees (0 = level, + = turned right),
// from the deviceorientation beta/gamma angles and the screen's rotation (0, 90, 180, 270).
// We work out which way "down" points on the screen, then measure its angle from straight down.
// `flat` is how upright the phone is (0 = lying flat on a table, 1 = standing up).
export function wheelAngle(beta, gamma, screenAngle = 0) {
  const b = (beta * Math.PI) / 180, g = (gamma * Math.PI) / 180;
  const dx = Math.sin(g) * Math.cos(b);
  const dy = -Math.sin(b);
  const th = (screenAngle * Math.PI) / 180;
  const sx = dx * Math.cos(th) - dy * Math.sin(th);
  const sy = dx * Math.sin(th) + dy * Math.cos(th);
  return { deg: (Math.atan2(sx, -sy) * 180) / Math.PI, flat: Math.hypot(sx, sy) };
}

// Any angle folded into -180..180.
export function wrapDeg(d) {
  return ((((d + 180) % 360) + 360) % 360) - 180;
}

// The average of some angles, done on the circle so 179° and -179° average to 180°, not 0°.
export function circularMeanDeg(samples) {
  if (!samples.length) return null;
  let x = 0, y = 0;
  for (const d of samples) {
    x += Math.cos((d * Math.PI) / 180);
    y += Math.sin((d * Math.PI) / 180);
  }
  return (Math.atan2(y, x) * 180) / Math.PI;
}

// Too wobbly to trust as a calibration? (Spread of the samples, in degrees.)
export function spreadDeg(samples, mean) {
  return samples.reduce((m, d) => Math.max(m, Math.abs(wrapDeg(d - mean))), 0);
}

// How tilt turns into steering. Change these to tune the feel; the phone's settings sheet
// changes sensitivity and invert.
export const DEFAULT_SHAPING = {
  deadZone: 3, // degrees around center that count as straight (stops drift from a shaky hand)
  fullLock: 35, // degrees of tilt for full steering lock (at sensitivity 1)
  expo: 0.4, // 0 = straight line; higher = finer control near the middle, still full lock at the edge
  smoothing: 0.045, // seconds; a light low-pass filter that removes jitter without noticeable lag
  sensitivity: 1, // 2 = full lock at half the tilt
  invert: false,
};

// Turns a wheel angle (degrees from center) into a steering value from -1 to 1.
// `prev` is the last value this returned and `dt` the seconds since then (for the smoothing).
export function shapeSteering(deg, prev, dt, options = DEFAULT_SHAPING) {
  const o = { ...DEFAULT_SHAPING, ...options };
  if (!Number.isFinite(deg)) return prev;
  const d = o.invert ? -deg : deg;
  const lock = Math.max(o.deadZone + 1, o.fullLock / Math.max(0.1, o.sensitivity));
  const mag = Math.abs(d);
  // Dead zone, then a straight 0..1 ramp up to full lock.
  let x = mag <= o.deadZone ? 0 : Math.min(1, (mag - o.deadZone) / (lock - o.deadZone));
  // Expo curve: gentle near the middle, full lock at the end.
  x = (1 - o.expo) * x + o.expo * x * x * x;
  const target = x === 0 ? 0 : Math.sign(d) * x; // (avoids returning -0)
  // Low-pass filter: move part of the way toward the target, more the longer it's been.
  if (o.smoothing <= 0) return target;
  const k = 1 - Math.exp(-Math.max(0, dt) / o.smoothing);
  return prev + (target - prev) * k;
}
