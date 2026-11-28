// Flick bowling: a swipe up the phone's pad becomes a throw (controller/flick.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { FlickReader } from "../../web/js/controller/flick.js";

const SIZE = 300; // the pad's height in pixels

// A swipe from the bottom of the pad: `steps` moves of `dy` pixels up, `ms` apart; `bend(i)` moves
// it sideways. Returns what the reader made of it when the finger lifts `pause` ms after the last move.
function swipe({ steps = 10, dy = 22, ms = 12, bend = () => 0, pause = 5 } = {}) {
  const f = new FlickReader();
  let t = 1000;
  f.start(150, 280, t, SIZE);
  for (let i = 1; i <= steps; i++) {
    t += ms;
    f.move(150 + bend(i), 280 - i * dy, t);
  }
  return f.finish(t + pause);
}

test("a quick straight swipe up is a fast, straight throw", () => {
  const r = swipe();
  assert.equal(r.valid, true);
  assert.ok(r.speed > 0.9, `speed ${r.speed}`);
  assert.ok(Math.abs(r.curve) < 0.05, `curve ${r.curve}`);
});

test("a slower swipe is a slower throw, never below the slowest ball", () => {
  const fast = swipe({ ms: 12 }), slow = swipe({ ms: 60 }), crawl = swipe({ ms: 200, pause: 5 });
  assert.ok(slow.valid && slow.speed < fast.speed, `${slow.speed} < ${fast.speed}`);
  assert.ok(crawl.valid);
  assert.equal(crawl.speed, 0.15);
});

test("bending the end of the swipe hooks the ball that way", () => {
  const right = swipe({ bend: (i) => (i > 6 ? (i - 6) ** 2 * 4 : 0) });
  const left = swipe({ bend: (i) => (i > 6 ? -((i - 6) ** 2) * 4 : 0) });
  assert.ok(right.valid && right.curve > 0.5, `right ${right.curve}`);
  assert.ok(left.valid && left.curve < -0.5, `left ${left.curve}`);
});

test("a slanted but straight swipe doesn't hook", () => {
  const r = swipe({ bend: (i) => i * 6 });
  assert.equal(r.valid, true);
  assert.ok(Math.abs(r.curve) < 0.1, `curve ${r.curve}`);
});

test("taps, short drags, sideways or downward swipes and a resting finger don't bowl", () => {
  const f = new FlickReader();
  f.start(10, 10, 0, SIZE);
  assert.equal(f.finish(80).valid, false, "a tap");
  assert.equal(swipe({ steps: 3 }).valid, false, "too short");
  assert.equal(swipe({ dy: 4, bend: (i) => i * 30 }).valid, false, "sideways");
  assert.equal(swipe({ dy: -22 }).valid, false, "downward");
  assert.equal(swipe({ pause: 400 }).valid, false, "the finger rested before letting go");
});

test("progress shows how far up the pad the swipe has come", () => {
  const f = new FlickReader();
  f.start(150, 280, 0, SIZE);
  assert.equal(f.progress(), 0);
  f.move(150, 280 - SIZE * 0.125, 10);
  assert.ok(Math.abs(f.progress() - 0.5) < 1e-9);
  f.move(150, 0, 20);
  assert.equal(f.progress(), 1);
});
