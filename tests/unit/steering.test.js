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
