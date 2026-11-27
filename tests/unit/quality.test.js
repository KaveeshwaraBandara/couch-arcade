// Automatic low graphics: when do slow frames switch it on?
import { test } from "node:test";
import assert from "node:assert/strict";
import { FrameWatch } from "../../web/js/render/quality.js";

// Feeds `seconds` of frames `ms` long; returns the time (s) it said "slow", or null.
function feed(watch, ms, seconds, start = 0) {
  for (let t = 0; t < seconds; t += ms / 1000) if (watch.add(ms / 1000)) return start + t;
  return null;
}

test("smooth 60 fps never switches", () => {
  assert.equal(feed(new FrameWatch(), 1000 / 60, 60), null);
});

test("steady 30 fps switches after the warm-up and about 3 seconds", () => {
  const at = feed(new FrameWatch(), 1000 / 30, 20);
  assert.ok(at > 5.9 && at < 7.5, `switched at ${at} s`); // 3 s warm-up + 3 s slow
});

test("slow frames while loading (the warm-up) don't count", () => {
  const w = new FrameWatch();
  assert.equal(feed(w, 100, 2.9), null); // 10 fps for almost 3 s while textures load
  assert.equal(feed(w, 1000 / 60, 30), null);
});

test("a one-off hiccup doesn't switch; slow spells are forgiven by fast ones", () => {
  const w = new FrameWatch();
  feed(w, 1000 / 60, 5);
  assert.equal(w.add(0.1), false); // one 100 ms frame (a garbage collection, say)
  assert.equal(feed(w, 1000 / 60, 10), null);
  assert.equal(feed(w, 1000 / 30, 2), null); // 2 s slow …
  assert.equal(feed(w, 1000 / 60, 5), null); // … then smooth again: the count goes back down
  assert.equal(feed(w, 1000 / 30, 2), null); // so another 2 s slow isn't enough either
});

test("very slow frames switch soon; a long pause (hidden tab) doesn't count", () => {
  const at = feed(new FrameWatch(), 333, 20); // 3 fps
  assert.ok(at > 5.5 && at < 7.5, `switched at ${at} s`);
  const w = new FrameWatch();
  feed(w, 1000 / 60, 5);
  assert.equal(w.add(45), false); // back after 45 s in another tab
  assert.equal(feed(w, 1000 / 60, 10), null);
});
