// Swing detection on sample sensor data (tests/fixtures/swings.json; see make-swings.mjs).
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { SwingDetector, motionSample } from "../../web/js/controller/motion.js";

const data = JSON.parse(readFileSync(new URL("../fixtures/swings.json", import.meta.url), "utf8"));

// Plays a trace through the detector: pad pressed at the first sample, let go at releaseAt.
function play(trace) {
  const d = new SwingDetector();
  d.start(trace.samples[0].t);
  for (const s of trace.samples) d.add(s);
  return d.finish(trace.releaseAt);
}

test("harder swings throw faster; holding still doesn't throw at all", () => {
  const gentle = play(data.gentle), medium = play(data.medium), hard = play(data.hard);
  assert.ok(gentle.valid && medium.valid && hard.valid);
  assert.ok(gentle.speed < medium.speed && medium.speed < hard.speed, `${gentle.speed} < ${medium.speed} < ${hard.speed}`);
  assert.ok(hard.speed > 0.8, `a hard swing is near full speed (${hard.speed.toFixed(2)})`);
  assert.ok(gentle.speed > 0.15 && gentle.speed < 0.6, `a gentle swing is gentle (${gentle.speed.toFixed(2)})`);
  const still = play(data.still);
  assert.equal(still.valid, false);
  assert.equal(still.speed, 0);
});

test("turning the wrist at the end curves the ball, each way", () => {
  const right = play(data.hardHookRight), left = play(data.hardHookLeft), straight = play(data.hard);
  assert.ok(right.curve > 0.5, `right ${right.curve.toFixed(2)}`);
  assert.ok(left.curve < -0.5, `left ${left.curve.toFixed(2)}`);
  assert.ok(Math.abs(straight.curve) < 0.2, `straight ${straight.curve.toFixed(2)}`);
});

test("a single noisy spike doesn't count as a hard swing", () => {
  const trace = structuredClone(data.still);
  trace.samples[10].a = [0, 0, 40]; // one bad reading
  const out = play(trace);
  assert.ok(out.peak < 20, `peak ${out.peak.toFixed(1)}`);
});

test("phones without gravity-free acceleration still work", () => {
  const gravity = [0, 0, 0];
  // Phone lying still: about 9.8 m/s² straight down, which the running average learns.
  let s;
  for (let i = 0; i < 200; i++) s = motionSample({ accelerationIncludingGravity: { x: 0, y: 0, z: 9.81 } }, gravity, i * 16);
  assert.ok(Math.hypot(...s.a) < 0.2, "gravity removed once it has settled");
  const lin = motionSample({ acceleration: { x: 1, y: 2, z: 3 }, rotationRate: { alpha: 4, beta: 5, gamma: 6 } }, gravity, 0);
  assert.deepEqual(lin, { t: 0, a: [1, 2, 3], r: [4, 5, 6] });
});

test("the live gauge rises during a swing and ends where the throw's speed comes from", () => {
  const d = new SwingDetector();
  const trace = data.hard;
  d.start(trace.samples[0].t);
  assert.equal(d.level(), 0);
  let last = 0;
  for (const s of trace.samples) {
    d.add(s);
    assert.ok(d.level() >= last, "never drops while the pad is held");
    last = d.level();
  }
  assert.ok(last > 0.3, `level ${last}`);
  const r = d.finish(trace.releaseAt);
  assert.ok(Math.abs(r.speed - (0.15 + last * 0.85)) < 1e-9, `${r.speed} vs ${last}`);
  assert.equal(d.level(), 0, "nothing showing once let go");
});
