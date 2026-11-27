// AI drivers: they fill the grid, finish races on every track, and harder bots are faster.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRace, addCar, startCountdown, backToLobby, step, autopilotSteer, fillGrid, TRACK_LIST, LAPS,
} from "../../web/js/sim/index.js";
import { seededRandom } from "../../web/js/sim/random.js";

const DT = 1 / 60;

// Two "players" on autopilot plus bots up to `grid`, raced to the end. Returns the race and events.
function botRace(track, skill, grid = 6, seed = 1) {
  const race = createRace(track);
  race.rand = seededRandom(seed);
  addCar(race, "a", "Ada");
  addCar(race, "b", "Bo");
  fillGrid(race, addCar, grid, skill);
  startCountdown(race);
  const events = [];
  for (let t = 0; t < 300 && race.phase !== "results"; t += DT) {
    for (const c of race.cars.values()) if (c.kind !== "bot") c.steer = autopilotSteer(race, c);
    step(race, DT);
    events.push(...race.events);
  }
  return { race, events };
}

test("bots fill the grid with their own colours, ready to race", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  addCar(race, "b", "Bo");
  fillGrid(race, addCar, 6, "hard");
  const cars = [...race.cars.values()];
  assert.equal(cars.length, 6);
  assert.equal(cars.filter((c) => c.kind === "bot").length, 4);
  assert.equal(new Set(cars.map((c) => c.color)).size, 6, "no shared colours");
  assert.ok(cars.filter((c) => c.kind === "bot").every((c) => c.ready && c.bot.skill === "hard"));
  fillGrid(race, addCar, 4, "easy"); // refilling replaces the old bots
  assert.equal(race.cars.size, 4);
  fillGrid(race, addCar, 0);
  assert.equal(race.cars.size, 2, "grid 0 = no bots");
});

test("bots leave when everyone goes back to the lobby", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  fillGrid(race, addCar, 4);
  startCountdown(race);
  backToLobby(race);
  assert.deepEqual([...race.cars.keys()], ["a"]);
});

// The race ends 20 s after the winner, so slower bots may not cross the line; what matters is
// that every bot races the whole way round at a sensible pace and never gets stuck.
for (const track of TRACK_LIST) {
  for (const skill of ["easy", "medium", "hard"]) {
    test(`${skill} bots race the whole distance on ${track.name}`, () => {
      const { race } = botRace(track, skill);
      assert.equal(race.phase, "results", "the race ended");
      const bots = [...race.cars.values()].filter((c) => c.kind === "bot");
      for (const c of bots) {
        const laps = c.finished ? LAPS : c.progress / track.n;
        assert.ok(laps > LAPS - 0.8, `${c.name} only got ${laps.toFixed(2)} laps`);
      }
      assert.ok(bots.some((c) => c.finished), "at least one bot finished");
    });
  }
}

test("hard bots are faster than easy bots", () => {
  const avg = (skill) => {
    let total = 0, n = 0;
    for (const seed of [1, 2, 3]) {
      const { race } = botRace(TRACK_LIST[1], skill, 6, seed);
      for (const c of race.cars.values()) if (c.kind === "bot" && c.finished) { total += c.finishTime; n++; }
    }
    return total / n;
  };
  const easy = avg("easy"), hard = avg("hard");
  assert.ok(hard < easy * 0.97, `hard ${hard.toFixed(1)}s vs easy ${easy.toFixed(1)}s`);
});

test("bots use their items, and hard bots drift", () => {
  const { events } = botRace(TRACK_LIST[1], "hard");
  const botUses = events.filter((e) => e.kind === "itemUse" && e.pid.startsWith("bot"));
  assert.ok(botUses.length >= 4, `${botUses.length} items used by bots`);
  const drifts = events.filter((e) => e.kind === "driftBoost" && e.pid.startsWith("bot"));
  assert.ok(drifts.length >= 1, `${drifts.length} drift boosts`);
});
