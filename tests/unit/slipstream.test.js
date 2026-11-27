// Slipstream: close behind another car, pointing the same way, for 0.7 s or more = up to +8% top speed.
import { test } from "node:test";
import assert from "node:assert/strict";
import { MAX_SPEED, SLIP_BONUS, SLIP_DELAY } from "../../web/js/sim/constants.js";
import { inSlipstream, updateSlipstream } from "../../web/js/sim/slipstream.js";
import { createRace, addCar, startCountdown, step, autopilotSteer } from "../../web/js/sim/index.js";

const car = (x, y, a = 0, v = 300) => ({ x, y, a, v, layer: 0, slipTime: 0, slipBonus: 0 });

test("only directly behind, close, and lined up counts", () => {
  const leader = car(500, 300);
  assert.equal(inSlipstream(car(420, 300), [leader]), true, "80 behind");
  assert.equal(inSlipstream(car(350, 300), [leader]), false, "150 behind is too far");
  assert.equal(inSlipstream(car(440, 360), [leader]), false, "60 to the side");
  assert.equal(inSlipstream(car(420, 300, Math.PI / 2), [leader]), false, "pointing a different way");
  assert.equal(inSlipstream(car(580, 300), [leader]), false, "in front doesn't count");
  assert.equal(inSlipstream(car(420, 300), [{ ...leader, layer: 1 }]), false, "it's up on the bridge");
  assert.equal(inSlipstream(car(420, 300), [{ ...leader, v: 20 }]), false, "a parked car has no wake");
});

test("the bonus starts after 0.7 s, builds to +8%, and fades after pulling out", () => {
  const leader = car(500, 300), follower = car(420, 300);
  const dt = 1 / 60;
  let t = 0;
  for (; t < SLIP_DELAY - 0.05; t += dt) updateSlipstream([leader, follower], dt);
  assert.equal(follower.slipBonus, 0, "nothing yet");
  for (; t < 2; t += dt) updateSlipstream([leader, follower], dt);
  assert.ok(Math.abs(follower.slipBonus - SLIP_BONUS) < 1e-9, "full bonus");
  assert.equal(leader.slipBonus, 0, "the car in front gets nothing");
  follower.y += 80; // pull out to pass
  updateSlipstream([leader, follower], dt);
  assert.ok(follower.slipBonus > 0, "still a moment of extra speed to overtake with");
  for (let i = 0; i < 60; i++) updateSlipstream([leader, follower], dt);
  assert.equal(follower.slipBonus, 0);
});

test("in a real race, the follower's top speed goes past the normal maximum", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  addCar(race, "b", "Bo");
  startCountdown(race);
  while (race.phase !== "racing") step(race, 1 / 60);
  const [a, b] = [...race.cars.values()];
  // Ada follows the road; Bo is kept 70 units behind her, lined up (as a player tucking in would).
  for (let i = 0; i < 180; i++) {
    a.steer = autopilotSteer(race, a);
    b.steer = 0;
    b.x = a.x - Math.cos(a.a) * 70; b.y = a.y - Math.sin(a.a) * 70; b.a = b.va = a.a; b.idx = a.idx;
    step(race, 1 / 60);
  }
  assert.ok(b.v > MAX_SPEED * 1.05, `follower at ${b.v.toFixed(0)} (max ${MAX_SPEED})`);
  assert.ok(a.v <= MAX_SPEED + 1e-9);
});
