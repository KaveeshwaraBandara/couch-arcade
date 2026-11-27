import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRace, addCar, startCountdown, backToLobby, step, pickCar, setReady, readyCount, everyoneReady,
  takenColors, autopilotSteer, CAR_MODELS,
} from "../../web/js/sim/index.js";

const isPhone = (pid) => !pid.startsWith("kb");

test("new players get different colours, and can't pick a taken one", () => {
  const race = createRace();
  const a = addCar(race, "a", "Ada");
  const b = addCar(race, "b", "Bo");
  assert.notEqual(a.color, b.color);
  assert.equal(pickCar(race, "b", { color: a.color }), false, "taken colour refused");
  assert.notEqual(b.color, a.color);
  assert.equal(pickCar(race, "b", { color: 5, model: 3 }), true);
  assert.deepEqual([b.color, b.model], [5, 3]);
  assert.deepEqual(takenColors(race, "a"), [5]);
});

test("picks outside the allowed range are ignored", () => {
  const race = createRace();
  const a = addCar(race, "a", "Ada");
  const before = [a.color, a.model];
  assert.equal(pickCar(race, "a", { color: 99, model: CAR_MODELS }), false);
  assert.equal(pickCar(race, "a", { color: -1, model: 1.5 }), false);
  assert.equal(pickCar(race, "a", { color: "2" }), false);
  assert.deepEqual([a.color, a.model], before);
});

test("ready players can't change cars, and picks only happen in the lobby", () => {
  const race = createRace();
  const a = addCar(race, "a", "Ada");
  setReady(race, "a", true);
  assert.equal(pickCar(race, "a", { model: (a.model + 1) % CAR_MODELS }), false);
  setReady(race, "a", false);
  startCountdown(race);
  assert.equal(pickCar(race, "a", { model: (a.model + 1) % CAR_MODELS }), false);
  assert.equal(setReady(race, "a", true), false);
});

test("everyone ready counts phone players only, and needs at least one", () => {
  const race = createRace();
  addCar(race, "kb1", "Keys 1");
  assert.equal(everyoneReady(race, isPhone), false, "keyboard players alone never auto-start");
  addCar(race, "a", "Ada");
  addCar(race, "b", "Bo");
  setReady(race, "a", true);
  assert.deepEqual(readyCount(race, isPhone), { ready: 1, total: 2 });
  assert.equal(everyoneReady(race, isPhone), false);
  setReady(race, "b", true);
  assert.equal(everyoneReady(race, isPhone), true);
});

test("going back to the lobby clears ready", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  setReady(race, "a", true);
  startCountdown(race);
  backToLobby(race);
  assert.equal(race.cars.get("a").ready, false);
});

test("someone joining mid-race doesn't move anyone else", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  startCountdown(race);
  for (let i = 0; i < 60 * 8; i++) {
    for (const c of race.cars.values()) c.steer = autopilotSteer(race, c);
    step(race, 1 / 60);
  }
  const a = race.cars.get("a");
  const before = { x: a.x, y: a.y, progress: a.progress };
  addCar(race, "late", "Late");
  assert.deepEqual({ x: a.x, y: a.y, progress: a.progress }, before);
  assert.ok(race.cars.get("late").progress < 0, "the late car starts behind the line");
});
