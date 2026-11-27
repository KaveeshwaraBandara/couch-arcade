import { test } from "node:test";
import assert from "node:assert/strict";
import { wheelAngle, wrapDeg, circularMeanDeg, spreadDeg } from "../../web/js/controller/steering.js";

const near = (a, b, eps = 1e-6) => assert.ok(Math.abs(a - b) < eps, `${a} ≈ ${b}`);

test("wheelAngle: a phone held level in landscape is 0°, tilting turns it", () => {
  // Landscape (screen rotated 90°): gravity runs along the device's x axis, i.e. gamma ±90.
  near(wheelAngle(0, -90, 90).deg, 0);
  const right = wheelAngle(20, -70, 90).deg;
  const left = wheelAngle(-20, -70, 90).deg;
  assert.ok(Math.abs(right) > 10 && Math.abs(left) > 10);
  assert.ok(Math.sign(right) !== Math.sign(left), "tilting opposite ways steers opposite ways");
});

test("wheelAngle: lying flat on a table reads as flat", () => {
  assert.ok(wheelAngle(0, 0, 0).flat < 0.01);
  assert.ok(wheelAngle(90, 0, 0).flat > 0.99);
});

test("wrapDeg folds into -180..180", () => {
  near(wrapDeg(190), -170);
  near(wrapDeg(-190), 170);
  near(wrapDeg(30), 30);
  near(wrapDeg(720 + 5), 5);
});

test("circularMeanDeg averages across the ±180° seam", () => {
  near(Math.abs(circularMeanDeg([179, -179])), 180);
  near(circularMeanDeg([10, 20, 30]), 20, 1e-9);
  assert.equal(circularMeanDeg([]), null);
});

test("spreadDeg measures how steady the phone was held", () => {
  near(spreadDeg([10, 12, 8], 10), 2);
  near(spreadDeg([179, -179], 180), 1);
});

import { shapeSteering, DEFAULT_SHAPING } from "../../web/js/controller/steering.js";

// With smoothing off, shapeSteering is just the response curve.
const curve = (deg, extra = {}) => shapeSteering(deg, 0, 0, { smoothing: 0, ...extra });

test("shapeSteering: small wobbles inside the dead zone are straight ahead", () => {
  assert.equal(curve(0), 0);
  assert.equal(curve(DEFAULT_SHAPING.deadZone), 0);
  assert.equal(curve(-2.5), 0);
  assert.ok(curve(DEFAULT_SHAPING.deadZone + 1) > 0);
});

test("shapeSteering: full lock at the full-lock angle, and never more", () => {
  near(curve(DEFAULT_SHAPING.fullLock), 1);
  near(curve(-DEFAULT_SHAPING.fullLock), -1);
  near(curve(90), 1);
  near(curve(-170), -1);
});

test("shapeSteering: the expo curve gives finer control near the middle", () => {
  const half = (DEFAULT_SHAPING.deadZone + DEFAULT_SHAPING.fullLock) / 2;
  assert.ok(curve(half) < 0.5, "less than linear halfway");
  assert.ok(curve(half) > 0.2, "but still clearly steering");
  near(curve(half, { expo: 0 }), 0.5);
  // Always increasing.
  let last = -1;
  for (let d = -40; d <= 40; d += 0.5) { const v = curve(d); assert.ok(v >= last); last = v; }
});

test("shapeSteering: invert and sensitivity", () => {
  near(curve(20, { invert: true }), -curve(20));
  assert.ok(curve(15, { sensitivity: 2 }) > curve(15), "higher sensitivity steers more for the same tilt");
  near(curve(DEFAULT_SHAPING.fullLock / 2, { sensitivity: 2 }), 1);
});

test("shapeSteering: the low-pass filter smooths but catches up quickly", () => {
  const dt = 1 / 60;
  let v = 0;
  v = shapeSteering(40, v, dt);
  assert.ok(v > 0.2 && v < 0.6, `one frame moves part of the way (${v})`);
  for (let i = 0; i < 12; i++) v = shapeSteering(40, v, dt); // 0.2 s later
  assert.ok(v > 0.98, `settles within 0.2 s (${v})`);
  assert.equal(shapeSteering(40, 0.3, 0), 0.3, "no time passed: no change");
  assert.equal(shapeSteering(NaN, 0.3, dt), 0.3, "bad sensor readings are ignored");
});
