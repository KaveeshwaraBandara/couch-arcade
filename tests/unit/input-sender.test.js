import { test } from "node:test";
import assert from "node:assert/strict";
import { InputSender } from "../../web/js/controller/input-sender.js";

function setup() {
  const sent = [];
  const s = new InputSender((m) => { sent.push(m); return true; });
  return { s, sent };
}

test("sends straight away when steering changes, not for tiny wobbles", () => {
  const { s, sent } = setup();
  assert.equal(s.update(0, 0), true, "first value always goes out");
  assert.equal(s.update(2, 100), false, "a change of 2 is within the threshold");
  assert.equal(s.update(30, 120), true);
  assert.deepEqual(sent.at(-1), { t: "in", s: 30, b: false, h: false });
});

test("never more than 20 messages a second, even when steering changes every frame", () => {
  const { s, sent } = setup();
  for (let t = 0; t < 1000; t += 1000 / 60) {
    s.update(Math.sin(t / 50) * 100, t);
    s.tick(t);
  }
  assert.ok(sent.length <= 20, `sent ${sent.length}`);
  // With 60 Hz sensor events the 50 ms gap usually ends on the 4th frame (66 ms), so ~15-20.
  assert.ok(sent.length >= 15, `but close to the cap (${sent.length})`);
});

test("a change held back by the rate limit goes out on the next tick", () => {
  const { s, sent } = setup();
  s.update(0, 0);
  assert.equal(s.update(50, 10), false, "too soon");
  assert.equal(s.tick(49), false);
  assert.equal(s.tick(50), true);
  assert.equal(sent.at(-1).s, 50);
});

test("BOOST is never lost and is sent once", () => {
  const { s, sent } = setup();
  s.update(0, 0);
  s.update(0, 10, true); // pressed during the rate-limit gap
  s.tick(50);
  assert.equal(sent.filter((m) => m.b).length, 1);
  s.tick(200);
  assert.equal(sent.filter((m) => m.b).length, 1, "not repeated");
});

test("holding still sends only a heartbeat every half second", () => {
  const { s, sent } = setup();
  for (let t = 0; t <= 2000; t += 25) { s.update(10, t); s.tick(t); }
  assert.equal(sent.length, 5, "t = 0, 500, 1000, 1500, 2000");
});

test("if the socket is closed, it tries again later", () => {
  let open = false;
  const sent = [];
  const s = new InputSender((m) => { if (open) sent.push(m); return open; });
  assert.equal(s.update(40, 0, true), false);
  open = true;
  assert.equal(s.tick(10), true);
  assert.deepEqual(sent, [{ t: "in", s: 40, b: true, h: false }]);
});

test("holding and letting go of BOOST are sent straight away (that's how you drift)", () => {
  const { s, sent } = setup();
  s.update(80, 0);
  s.update(80, 100, true, true); // press and hold
  assert.deepEqual(sent.at(-1), { t: "in", s: 80, b: true, h: true });
  s.update(80, 400, false, true); // still holding: nothing new to say
  assert.equal(sent.length, 2);
  s.update(80, 450, false, false); // let go
  assert.deepEqual(sent.at(-1), { t: "in", s: 80, b: false, h: false });
});

test("the gamepad's pedals and DRIFT button go out when they change", () => {
  const sent = [];
  const s = new InputSender((m) => { sent.push(m); return true; });
  s.update(0, 0, false, false, { g: 0, k: 0, d: false });
  s.update(0, 100, false, false, { g: 100, k: 0, d: false });
  assert.equal(sent.at(-1).g, 100, "GAS pressed");
  s.update(0, 200, false, false, { g: 0, k: 100, d: true });
  assert.deepEqual([sent.at(-1).g, sent.at(-1).k, sent.at(-1).d], [0, 100, true]);
  const n = sent.length;
  s.tick(260);
  assert.equal(sent.length, n, "nothing changed: no new message before the heartbeat");
});
