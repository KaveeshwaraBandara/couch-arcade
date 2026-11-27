// Everything at once, on every track: two autopilot players and four hard bots, with drifting,
// slipstream, items and catch-up all switched on. Checks the race holds together.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRace, addCar, startCountdown, step, autopilotSteer, fillGrid, TRACK_LIST, LAPS,
} from "../../web/js/sim/index.js";
import { seededRandom } from "../../web/js/sim/random.js";

const DT = 1 / 60;

for (const track of TRACK_LIST) {
  test(`${track.name}: a full race with every feature on holds together`, () => {
    const race = createRace(track);
    race.rand = seededRandom(7);
    race.settings.catchUp = "high";
    addCar(race, "a", "Ada");
    addCar(race, "b", "Bo");
    fillGrid(race, addCar, 6, "hard");
    startCountdown(race);

    const laps = new Map([...race.cars.keys()].map((pid) => [pid, []]));
    const seen = new Set();
    let slipSteps = 0;
    for (let t = 0; t < 300 && race.phase !== "results"; t += DT) {
      for (const c of race.cars.values()) {
        if (c.kind === "bot") continue;
        c.steer = autopilotSteer(race, c);
        if (c.item) c.wantUse = true;
      }
      step(race, DT);
      for (const e of race.events) {
        seen.add(e.kind);
        if (e.kind === "lap") laps.get(e.pid).push(e.lap);
      }
      for (const c of race.cars.values()) if (c.slipBonus > 0) slipSteps++;
      for (const c of race.cars.values()) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y) && Number.isFinite(c.v), `${c.name} stays a real number`);
    }

    assert.equal(race.phase, "results");
    for (const c of race.cars.values()) {
      // Laps only ever count up by one, in order.
      const l = laps.get(c.pid);
      assert.deepEqual(l, l.map((_, i) => i + 2), `${c.name} laps ${l}`);
      if (c.finished) assert.equal(c.lap, LAPS + 1);
    }
    assert.ok(race.finishOrder.length >= 3, "most of the field finished");
    for (const kind of ["boost", "driftBoost", "itemPick", "itemUse", "bump"]) assert.ok(seen.has(kind), `saw a ${kind}`);
    assert.ok(slipSteps > 0, "somebody got a tow");
  });
}
