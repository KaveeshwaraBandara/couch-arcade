// What the relay lets phones send (relay/src/protocol.js).
import { test } from "node:test";
import assert from "node:assert/strict";
import { cleanControllerMessage as clean } from "../../relay/src/protocol.js";

test("known phone messages pass, rebuilt from their checked fields only", () => {
  assert.deepEqual(clean({ t: "in", s: 42.4, b: true, h: false, evil: "<script>" }), { t: "in", s: 42, b: true, h: false });
  assert.deepEqual(clean({ t: "in", s: 900 }), { t: "in", s: 100, b: false, h: false }, "steering is clamped");
  assert.deepEqual(clean({ t: "ping", id: 7, rtt: 41.6 }), { t: "ping", id: 7, rtt: 42 });
  assert.deepEqual(clean({ t: "pick", color: 3, model: "x" }), { t: "pick", color: 3, model: undefined });
  assert.deepEqual(clean({ t: "ready", on: "yes" }), { t: "ready", on: false }, "only a real true counts");
  assert.deepEqual(clean({ t: "vote", id: "figure8" }), { t: "vote", id: "figure8" });
  assert.deepEqual(clean({ t: "use", x: 1 }), { t: "use" });
});

test("the racing gamepad's pedals and camera button get through", () => {
  assert.deepEqual(clean({ t: "in", s: -20, b: false, h: true, g: 100, k: 0, d: true }), { t: "in", s: -20, b: false, h: true, g: 100, k: 0, d: true });
  assert.deepEqual(clean({ t: "in", s: 0, g: 250, k: -5 }), { t: "in", s: 0, b: false, h: false, g: 100, k: 0 }, "pedals are clamped");
  assert.deepEqual(clean({ t: "in", s: 0, g: "lots" }), { t: "in", s: 0, b: false, h: false }, "a bad pedal is left out");
  assert.deepEqual(clean({ t: "cam", x: 1 }), { t: "cam" });
});

test("Saucer Sumo's stick, DASH and BRACE get through", () => {
  assert.deepEqual(clean({ t: "in", x: 55.4, y: -120, d: true, b: true }), { t: "in", x: 55, y: -100, b: true, d: true });
  assert.deepEqual(clean({ t: "in", x: 0, y: 0, d: "yes", b: 1 }), { t: "in", x: 0, y: 0, b: false, d: false }, "only a real true counts");
  assert.equal(clean({ t: "in", x: 10 }), null, "a stick needs both x and y");
});

test("anything else is dropped", () => {
  assert.equal(clean({ t: "in", s: "fast" }), null);
  assert.equal(clean({ t: "vote", id: "<img src=x>" }), null);
  assert.equal(clean({ t: "join" }), null, "phones can't pretend to be the relay");
  assert.equal(clean({ t: "state" }), null);
  assert.equal(clean({}), null);
});

test("bowling messages: aim and throw, clamped", () => {
  assert.deepEqual(clean({ t: "aim", x: -250 }), { t: "aim", x: -100 });
  assert.deepEqual(clean({ t: "bowl", s: 87.6, c: -30, extra: 1 }), { t: "bowl", s: 88, c: -30 });
  assert.equal(clean({ t: "bowl", s: "fast", c: 0 }), null);
  assert.equal(clean({ t: "aim" }), null);
});

test("mini golf messages: the aim angle and the putt, clamped", () => {
  assert.deepEqual(clean({ t: "aim", a: -1234.4 }), { t: "aim", a: -1234 });
  assert.deepEqual(clean({ t: "aim", a: 9000 }), { t: "aim", a: 3142 });
  assert.deepEqual(clean({ t: "aim", x: 40, a: 500 }), { t: "aim", x: 40 }); // bowling's x wins
  assert.deepEqual(clean({ t: "putt", p: 640, a: 120, extra: 1 }), { t: "putt", p: 640, a: 120 });
  assert.deepEqual(clean({ t: "putt", p: 5000, a: -4000 }), { t: "putt", p: 1000, a: -3142 });
  assert.equal(clean({ t: "putt", p: 500 }), null);
  assert.equal(clean({ t: "putt", a: 0 }), null);
  assert.equal(clean({ t: "putt", p: "hard", a: 0 }), null);
});
