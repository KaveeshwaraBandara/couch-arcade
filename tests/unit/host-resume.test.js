import { test } from "node:test";
import assert from "node:assert/strict";
import { createRace, addCar, startCountdown, step, fillGrid, setTrack, trackById, autopilotSteer } from "../../web/js/sim/index.js";
import { saveRace, loadSaved, restoreRace } from "../../web/js/host-resume.js";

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
  saveRace(race, "ABCD", { keyboardCount: 1 }, store);

  const data = loadSaved("ABCD", store);
  assert.equal(data.keyboardCount, 1);
  const back = createRace();
  restoreRace(back, data);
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
  saveRace(race, "ABCD", {}, store);
  assert.equal(loadSaved("WXYZ", store), null);
  assert.equal(loadSaved("ABCD", store, Date.now() + 11 * 60 * 1000), null);
  assert.ok(loadSaved("ABCD", store));
});
