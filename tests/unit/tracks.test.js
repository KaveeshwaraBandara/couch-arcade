// Every track can be raced start to finish, and laps count correctly on each one.
import { test } from "node:test";
import assert from "node:assert/strict";
import { createRace, addCar, startCountdown, step, autopilotSteer, TRACK_LIST, LAPS } from "../../web/js/sim/index.js";

const DT = 1 / 60;

for (const track of TRACK_LIST) {
  test(`${track.name}: a two-car autopilot race counts every lap and finishes`, () => {
    const race = createRace(track);
    addCar(race, "a", "Ada");
    addCar(race, "b", "Bo");
    startCountdown(race);
    const laps = { a: [], b: [] };
    let maxLayer = 0;
    for (let t = 0; t < 240 && race.phase !== "results"; t += DT) {
      for (const car of race.cars.values()) car.steer = autopilotSteer(race, car);
      step(race, DT);
      for (const ev of race.events) if (ev.kind === "lap") laps[ev.pid].push(ev.lap);
      for (const car of race.cars.values()) maxLayer = Math.max(maxLayer, car.layer);
    }
    assert.equal(race.phase, "results", "finished within 4 minutes");
    assert.deepEqual(laps.a, [2, 3]);
    assert.deepEqual(laps.b, [2, 3]);
    for (const car of race.cars.values()) {
      assert.equal(car.lap, LAPS + 1);
      assert.ok(car.finishTime > 15, `${track.id}: a 3-lap race takes a while (${car.finishTime.toFixed(1)}s)`);
    }
    // Only the figure eight has a bridge to drive over.
    assert.equal(maxLayer, track.bridge ? 1 : 0);
  });
}
