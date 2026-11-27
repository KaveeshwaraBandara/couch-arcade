import { test } from "node:test";
import assert from "node:assert/strict";
import { createRace, addCar, startCountdown, step, fillGrid, setTrack, trackById, autopilotSteer } from "../../web/js/sim/index.js";
import { saveSession, loadSession } from "../../web/js/host-resume.js";
import { serializeRace, restoreRace } from "../../web/js/games/tilt-racers/resume.js";

function memoryStorage() {
  const m = new Map();
  return { getItem: (k) => m.get(k) ?? null, setItem: (k, v) => m.set(k, String(v)) };
}

test("a race saved mid-way comes back the same, with phones waiting to reconnect", () => {
  const race = createRace();
  setTrack(race, trackById("twisty"));
  addCar(race, "p1", "Ada");
  addCar(race, "kb1", "Keys 1", "keys");
  fillGrid(race, addCar, 4, "hard");
  race.settings.catchUp = "high";
  startCountdown(race);
  for (let i = 0; i < 60 * 8; i++) {
    for (const c of race.cars.values()) if (c.kind !== "bot") c.steer = autopilotSteer(race, c);
    step(race, 1 / 60);
  }
  const store = memoryStorage();
  saveSession("ABCD", { game: "tilt-racers", state: serializeRace(race), keyboardCount: 1 }, store);

  const data = loadSession("ABCD", store);
  assert.equal(data.keyboardCount, 1);
  assert.equal(data.game, "tilt-racers");
  const back = createRace();
  restoreRace(back, data.state);
  assert.equal(back.track.id, "twisty");
  assert.equal(back.phase, "racing");
  assert.ok(Math.abs(back.time - race.time) < 1e-9);
  assert.equal(back.settings.catchUp, "high");
  assert.deepEqual([...back.cars.keys()], [...race.cars.keys()]);
  const p1 = back.cars.get("p1");
  assert.equal(p1.connected, false, "phones reconnect through the relay");
  assert.equal(p1.progress, race.cars.get("p1").progress);
  assert.equal(back.cars.get("kb1").connected, true);
  assert.ok([...back.cars.values()].filter((c) => c.kind === "bot").every((c) => c.connected && c.bot.skill === "hard"));
  // And the restored race keeps running.
  back.cars.get("p1").connected = true;
  for (let i = 0; i < 60; i++) step(back, 1 / 60);
  assert.ok(back.time > race.time);
});

test("nothing comes back for a different room, or after too long", () => {
  const store = memoryStorage();
  const race = createRace();
  addCar(race, "p1", "Ada");
  saveSession("ABCD", { game: "tilt-racers", state: serializeRace(race) }, store);
  assert.equal(loadSession("WXYZ", store), null);
  assert.equal(loadSession("ABCD", store, Date.now() + 11 * 60 * 1000), null);
  assert.ok(loadSession("ABCD", store));
});
