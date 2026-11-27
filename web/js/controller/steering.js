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
