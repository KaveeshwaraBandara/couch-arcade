// Drifting: hold BOOST while steering hard at speed; let go after a second or more for a mini-boost.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRace, addCar, startCountdown, step, DRIFT_BOOST_TIME, BOOST_COOLDOWN,
} from "../../web/js/sim/index.js";
import { driftLevel, angleDiff } from "../../web/js/sim/driving.js";

const DT = 1 / 60;

// One car at full speed on the speedway's start straight.
function racingCar() {
  const race = createRace();
  addCar(race, "a", "Ada");
  startCountdown(race);
  while (race.phase !== "racing") step(race, DT);
  const car = race.cars.get("a");
  car.v = 320;
  return { race, car };
}

// Holds BOOST and full steering for `seconds`, then lets go. Returns every event.
function drift(race, car, seconds) {
  const events = [];
  car.steer = 1;
  car.boostHeld = true;
  car.boostPress = true;
  for (let t = 0; t < seconds; t += DT) {
    car.v = Math.max(car.v, 300); // stay fast enough, as if on a long sweeping bend
    step(race, DT);
    events.push(...race.events);
  }
  car.boostHeld = false;
  step(race, DT);
  events.push(...race.events);
  return events;
}

test("holding BOOST while steering hard at speed drifts instead of boosting", () => {
  const { race, car } = racingCar();
  car.steer = 1;
  car.boostHeld = true;
  car.boostPress = true;
  step(race, DT);
  assert.equal(car.drifting, true);
  assert.equal(car.boostLeft, 0, "no boost fired");
  assert.equal(race.events.filter((e) => e.kind === "boost").length, 0);
  for (let i = 0; i < 30; i++) step(race, DT);
  // The nose turns further than the car is actually travelling: it's sliding.
  assert.ok(Math.abs(angleDiff(car.a, car.va)) > 0.15, `slide angle ${angleDiff(car.a, car.va)}`);
  assert.equal(car.sliding, true);
});

test("a short drift gives nothing; longer drifts give bigger mini-boosts", () => {
  const short = racingCar();
  const e0 = drift(short.race, short.car, 0.6);
  assert.equal(e0.filter((e) => e.kind === "driftBoost").length, 0);
  assert.equal(short.car.boostLeft, 0);

  const results = [1.2, 2.2, 3.4].map((secs) => {
    const { race, car } = racingCar();
    const events = drift(race, car, secs);
    const boost = events.find((e) => e.kind === "driftBoost");
    return { level: boost?.level, boostLeft: car.boostLeft };
  });
  assert.deepEqual(results.map((r) => r.level), [1, 2, 3]);
  results.forEach((r, i) => assert.ok(Math.abs(r.boostLeft - DRIFT_BOOST_TIME[i]) < 0.05, `level ${i + 1}: ${r.boostLeft}`));
});

test("drift charge levels show on the car while drifting", () => {
  const { race, car } = racingCar();
  car.steer = 1; car.boostHeld = true; car.boostPress = true;
  const seen = new Set();
  for (let t = 0; t < 3.3; t += DT) { car.v = 300; step(race, DT); seen.add(driftLevel(car)); }
  assert.deepEqual([...seen].sort(), [1, 2, 3, 4]);
});

test("a tap while going straight is a normal boost, and drifting still works during its cooldown", () => {
  const { race, car } = racingCar();
  car.steer = 0;
  car.boostPress = true; // tap
  step(race, DT);
  assert.ok(car.boostLeft > 0);
  assert.ok(car.cooldown > BOOST_COOLDOWN - 0.1, "BOOST is now recharging");
  const events = drift(race, car, 1.3);
  assert.equal(events.filter((e) => e.kind === "driftBoost").length, 1, "mini-boost even while BOOST recharges");
});

test("no drifting when slow, or off the road", () => {
  const slow = racingCar();
  slow.car.v = 100;
  slow.car.steer = 1; slow.car.boostHeld = true; slow.car.boostPress = true;
  step(slow.race, DT);
  assert.equal(slow.car.drifting, false);

  const off = racingCar();
  off.car.y -= off.race.track.halfWidth + 60; // out on the grass
  off.car.steer = 1; off.car.boostHeld = true; off.car.boostPress = true;
  step(off.race, DT);
  assert.equal(off.car.offRoad, true);
  assert.equal(off.car.drifting, false);
});
