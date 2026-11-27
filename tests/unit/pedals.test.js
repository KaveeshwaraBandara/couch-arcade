// Pedals, the DRIFT button and the walls beside the road.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRace, addCar, startCountdown, step } from "../../web/js/sim/index.js";
import { MAX_SPEED, WALL_MARGIN } from "../../web/js/sim/constants.js";

const DT = 1 / 60;

function racingCar() {
  const race = createRace();
  addCar(race, "a", "Ada");
  startCountdown(race);
  while (race.phase !== "racing") step(race, DT);
  return { race, car: race.cars.get("a") };
}
const run = (race, seconds) => { for (let t = 0; t < seconds; t += DT) step(race, DT); };

test("with no throttle value the car speeds up by itself (bots, keyboards, older phones)", () => {
  const { race, car } = racingCar();
  run(race, 0.9);
  assert.ok(car.v > MAX_SPEED * 0.6);
});

test("a phone's gas pedal sets the speed, and letting go coasts down", () => {
  const { race, car } = racingCar();
  car.throttle = 0;
  car.brake = 0;
  run(race, 1);
  assert.ok(car.v < 1, "no gas: the car stays on the grid");
  car.throttle = 1;
  run(race, 0.9);
  const fast = car.v;
  assert.ok(fast > MAX_SPEED * 0.6);
  car.throttle = 0;
  run(race, 0.5);
  assert.ok(car.v < fast && car.v > fast * 0.7, "coasting slows gently");
});

test("the brake stops the car quickly, then backs it up", () => {
  const { race, car } = racingCar();
  car.throttle = 1;
  run(race, 2);
  car.throttle = 0;
  car.brake = 1;
  run(race, 0.7);
  assert.ok(car.v <= 0, `stopped (v = ${car.v})`);
  run(race, 1);
  assert.ok(car.v < -30, "reversing");
});

test("the DRIFT button drifts without using the boost", () => {
  const { race, car } = racingCar();
  car.v = 320;
  car.steer = 1;
  car.driftHeld = true;
  step(race, DT);
  assert.equal(car.drifting, true);
  assert.equal(car.cooldown, 0, "boost still charged");
  car.driftHeld = false;
  car.v = 320;
  step(race, DT);
  assert.equal(car.drifting, false);
});

test("a car can't drive away from the track: a wall stops it", () => {
  const { race, car } = racingCar();
  const t = race.track;
  const [dx, dy] = t.dirAt(car.idx);
  // Point straight out of the road and floor it.
  car.a = car.va = Math.atan2(dx, -dy);
  car.steer = 0;
  run(race, 3);
  const dist = t.nearestIndex(car.x, car.y, -1).dist;
  assert.ok(dist <= t.halfWidth + WALL_MARGIN + 1, `stayed inside the wall (${dist.toFixed(1)})`);
});
