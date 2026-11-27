// Lap times and best-lap records.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRace, addCar, startCountdown, step, autopilotSteer } from "../../web/js/sim/index.js";
import { loadRecord, offerLap } from "../../web/js/records.js";

test("every full lap is timed, and each car keeps its best", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  startCountdown(race);
  const laps = [];
  for (let t = 0; t < 200 && race.phase !== "results"; t += 1 / 60) {
    race.cars.get("a").steer = autopilotSteer(race, race.cars.get("a"));
    step(race, 1 / 60);
    for (const e of race.events) if (e.lapTime) laps.push(e.lapTime);
  }
  const car = race.cars.get("a");
  assert.equal(laps.length, 3, "laps 1, 2 and 3 (the last one ends at the finish)");
  for (const l of laps) assert.ok(l > 5 && l < 60, `a lap takes a sensible time (${l.toFixed(1)}s)`);
  assert.ok(Math.abs(car.bestLap - Math.min(...laps)) < 1e-9);
  // The three laps add up to the race time from first crossing the line to the finish.
  assert.ok(laps.reduce((a, b) => a + b) <= car.finishTime);
});

test("records: only a faster lap replaces the saved one", () => {
  const store = new Map();
  const storage = { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v) };
  assert.equal(loadRecord("twisty", storage), null);
  assert.equal(offerLap("twisty", 14.2, "Ada", storage), true, "first lap is a record");
  assert.equal(offerLap("twisty", 15, "Bo", storage), false);
  assert.equal(offerLap("twisty", 14.2, "Bo", storage), false, "a tie isn't a new record");
  assert.equal(offerLap("twisty", 13.9, "Bo", storage), true);
  assert.deepEqual(loadRecord("twisty", storage), { time: 13.9, name: "Bo" });
  assert.equal(loadRecord("speedway", storage), null, "each track has its own");
  store.set("ca-best-twisty", "not json");
  assert.equal(loadRecord("twisty", storage), null, "bad data is ignored");
});

import { snapshot, fromSnapshot } from "../../web/js/sim/index.js";

test("results on remote screens show best laps and the record", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  race.cars.get("a").bestLap = 14.234;
  race.phase = "results";
  race.record = { time: 13.987, name: "Bo", isNew: true };
  const copy = fromSnapshot(JSON.parse(JSON.stringify(snapshot(race))));
  assert.equal(copy.cars.get("a").bestLap, 14.23);
  assert.deepEqual(copy.record, { time: 13.99, name: "Bo", isNew: true });
  race.phase = "racing";
  assert.equal(snapshot(race).rec, undefined, "only sent with the results");
});

test("an impossible lap (a jump in progress) is never timed", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  startCountdown(race);
  const car = race.cars.get("a");
  for (let t = 0; t < 10 && car.lap < 1; t += 1 / 60) { car.steer = autopilotSteer(race, car); step(race, 1 / 60); }
  assert.ok(car.lap >= 1, "lap 1 under way");
  car.progress += race.track.n; // jump a whole lap in one go
  step(race, 1 / 60);
  const lapEvent = race.events.find((e) => e.kind === "lap");
  assert.ok(lapEvent, "the lap still counts…");
  assert.equal(lapEvent.lapTime, null, "…but isn't timed");
  assert.equal(car.bestLap, 0);
});

test("the results carry every lap time, to remote screens too", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  startCountdown(race);
  for (let t = 0; t < 200 && race.phase !== "results"; t += 1 / 60) {
    race.cars.get("a").steer = autopilotSteer(race, race.cars.get("a"));
    step(race, 1 / 60);
  }
  const laps = race.cars.get("a").lapTimes;
  assert.equal(laps.length, 3);
  const copy = fromSnapshot(JSON.parse(JSON.stringify(snapshot(race))));
  assert.deepEqual(copy.cars.get("a").lapTimes, laps.map((t) => Math.round(t * 10) / 10));
});
