// Runs the simulation in Node (no browser) to check a whole race works end to end.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRace, addCar, removeCar, startCountdown, backToLobby, step, standings, snapshot, fromSnapshot, eventsFromSnapshot,
  autopilotSteer, LAPS, formatTime,
} from "../../web/js/sim/index.js";

const DT = 1 / 60;

// Steps the race with every car on autopilot until it reaches `phase` (or gives up).
function runUntil(race, phase, maxSeconds, drivers = new Map()) {
  const events = [];
  for (let t = 0; t < maxSeconds && race.phase !== phase; t += DT) {
    for (const car of race.cars.values()) {
      const drive = drivers.get(car.pid);
      car.steer = drive ? drive(race, car) : autopilotSteer(race, car);
    }
    step(race, DT);
    events.push(...race.events);
  }
  return events;
}

test("a two-car autopilot race reaches the results screen", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  addCar(race, "b", "Bo");
  assert.equal(race.phase, "lobby");

  assert.ok(startCountdown(race));
  assert.equal(race.phase, "countdown");
  runUntil(race, "racing", 5);
  assert.equal(race.phase, "racing");

  const events = runUntil(race, "results", 180);
  assert.equal(race.phase, "results", "race should finish within 3 minutes");

  const cars = [...race.cars.values()];
  assert.ok(cars.every((c) => c.finished), "both cars finished");
  assert.equal(race.finishOrder.length, 2);
  for (const car of cars) {
    assert.equal(car.lap, LAPS + 1, "finishing means starting lap LAPS+1");
    assert.ok(car.finishTime > 10, "a lap takes real time");
  }

  // Each car reported every lap after the first, and one finish.
  for (const pid of ["a", "b"]) {
    const laps = events.filter((e) => e.pid === pid && e.kind === "lap").map((e) => e.lap);
    assert.deepEqual(laps, [2, 3]);
    assert.equal(events.filter((e) => e.pid === pid && e.kind === "finish").length, 1);
  }

  // Standings put the winner first.
  assert.equal(standings(race)[0].pid, race.finishOrder[0]);
});

test("a car that drives backwards never gains laps", () => {
  const race = createRace();
  addCar(race, "r", "Reverse");
  startCountdown(race);
  runUntil(race, "racing", 5);
  const car = race.cars.get("r");
  car.a += Math.PI; // turn around on the grid
  const backwards = (r, c) => steerToward(r, c, -18);
  runUntil(race, "results", 40, new Map([["r", backwards]]));
  assert.equal(car.lap, 0);
  assert.ok(car.progress < 0);
});

test("boost needs a cooldown and reports an event", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  startCountdown(race);
  runUntil(race, "racing", 5);
  const car = race.cars.get("a");
  car.boostPress = true;
  step(race, DT);
  assert.ok(car.boostLeft > 0);
  assert.deepEqual(race.events.map((e) => e.kind), ["boost"]);
  car.boostPress = true;
  step(race, DT);
  assert.equal(race.events.filter((e) => e.kind === "boost").length, 0, "no second boost during cooldown");
});

test("leaving mid-race keeps the car; leaving in the lobby removes it", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  addCar(race, "b", "Bo");
  removeCar(race, "b");
  assert.equal(race.cars.size, 1);
  addCar(race, "b", "Bo");
  startCountdown(race);
  removeCar(race, "b");
  assert.equal(race.cars.size, 2);
  assert.equal(race.cars.get("b").connected, false);
  backToLobby(race);
  assert.equal(race.cars.size, 1, "disconnected cars are cleared when going back to the lobby");
});

test("a snapshot round-trips into a drawable race in the same order", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  addCar(race, "b", "Bo");
  startCountdown(race);
  runUntil(race, "racing", 5);
  runUntil(race, "never", 8);
  const copy = fromSnapshot(JSON.parse(JSON.stringify(snapshot(race))));
  assert.equal(copy.phase, "racing");
  assert.deepEqual(standings(copy).map((c) => c.pid), standings(race).map((c) => c.pid));
  const a = race.cars.get("a"), ca = copy.cars.get("a");
  assert.ok(Math.abs(a.x - ca.x) <= 0.5 && Math.abs(a.y - ca.y) <= 0.5);
});

test("formatTime shows seconds, then minutes", () => {
  assert.equal(formatTime(9.25), "9.3s");
  assert.equal(formatTime(75.04), "1:15.0");
});

// Steers toward a centerline point `ahead` samples away (negative = behind).
function steerToward(race, car, ahead) {
  const { points, n, nearestIndex } = race.track;
  const near = nearestIndex(car.x, car.y, car.idx);
  const p = points[(((near.idx + ahead) % n) + n) % n];
  let diff = Math.atan2(p[1] - car.y, p[0] - car.x) - car.a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.max(-1, Math.min(1, diff * 2.5));
}

test("a scrape reports one bump per cooldown, naming both cars", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  addCar(race, "b", "Bo");
  startCountdown(race);
  runUntil(race, "racing", 5);
  const a = race.cars.get("a"), b = race.cars.get("b");
  const bumps = [];
  for (let i = 0; i < 60; i++) {
    // Keep shoving the two cars into each other for one second.
    b.x = a.x + 20; b.y = a.y;
    step(race, DT);
    bumps.push(...race.events.filter((e) => e.kind === "bump"));
  }
  assert.ok(bumps.length >= 2 && bumps.length <= 4, `got ${bumps.length} bumps in 1 s`);
  assert.deepEqual([bumps[0].pid, bumps[0].other].sort(), ["a", "b"]);
  assert.ok(bumps[0].power > 0 && bumps[0].power <= 1);
});

test("hard steering at speed on the road makes a car slide", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  startCountdown(race);
  runUntil(race, "racing", 5);
  const car = race.cars.get("a");
  car.v = 300;
  car.steer = 1;
  step(race, DT);
  assert.equal(car.sliding, true);
  car.steer = 0.2;
  step(race, DT);
  assert.equal(car.sliding, false);
});

test("snapshots carry speed, slide flags and events for remote screens", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  addCar(race, "b", "Bo");
  startCountdown(race);
  runUntil(race, "racing", 5);
  const a = race.cars.get("a");
  a.v = 287.4; a.sliding = true; a.offRoad = false;
  const events = [
    { kind: "bump", pid: "a", other: "b", x: 100.4, y: 200.6, power: 0.456 },
    { kind: "boost", pid: "b" },
    { kind: "lap", pid: "a", lap: 2 },
    { kind: "finish", pid: "a", place: 1 },
  ];
  const wire = JSON.parse(JSON.stringify(snapshot(race, events)));
  const copy = fromSnapshot(wire);
  const ca = copy.cars.get("a");
  assert.equal(ca.v, 287);
  assert.equal(ca.sliding, true);
  assert.equal(ca.offRoad, false);
  assert.deepEqual(eventsFromSnapshot(wire), [
    { kind: "bump", pid: "a", other: "b", x: 100, y: 201, power: 0.46 },
    { kind: "boost", pid: "b" },
    { kind: "lap", pid: "a", lap: 2 },
    { kind: "finish", pid: "a", place: 1 },
  ]);
  assert.equal(snapshot(race).ev, undefined, "no events, no field");
  assert.ok(JSON.stringify(wire).length < 1000, "8 KB-ish budget per message is far away");
});
