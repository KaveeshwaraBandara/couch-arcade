import { test } from "node:test";
import assert from "node:assert/strict";
import { createRace, addCar, catchUpBonus, CATCH_UP } from "../../web/js/sim/index.js";

function race3(setting) {
  const race = createRace();
  ["a", "b", "c"].forEach((p) => addCar(race, p, p));
  race.settings.catchUp = setting;
  const n = race.track.n;
  race.cars.get("a").progress = n * 2; // leader
  race.cars.get("b").progress = n * 2 - n * 0.25; // a quarter lap behind
  race.cars.get("c").progress = n * 1; // a whole lap behind
  return race;
}

test("catch-up: nothing for the leader, more the further behind, capped at the setting", () => {
  const race = race3("high");
  const [a, b, c] = ["a", "b", "c"].map((p) => catchUpBonus(race, race.cars.get(p)));
  assert.equal(a, 0);
  assert.ok(Math.abs(b - CATCH_UP.high / 2) < 1e-9, "half the bonus a quarter lap back");
  assert.equal(c, CATCH_UP.high, "full bonus, never more");
});

test("catch-up off gives nothing; low gives less than high; finished cars get nothing", () => {
  const off = race3("off");
  assert.equal(catchUpBonus(off, off.cars.get("c")), 0);
  const low = race3("low");
  assert.equal(catchUpBonus(low, low.cars.get("c")), CATCH_UP.low);
  assert.ok(CATCH_UP.low < CATCH_UP.high);
  low.cars.get("c").finished = true;
  assert.equal(catchUpBonus(low, low.cars.get("c")), 0);
});
