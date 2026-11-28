// Putting on the phone (controller/putt-stroke.js): a swing of the phone like a putter, pulling
// back on the pad, and the power meter.
import { test } from "node:test";
import assert from "node:assert/strict";
import { PuttStroke, PullBack, powerMeter } from "../../web/js/controller/putt-stroke.js";

// A putting stroke about one axis of the phone (`axis`, sign `dir` for the backswing): turning back
// at up to `back` °/s, a stop at the top, then through at up to `through` °/s and slowing in the
// follow-through. Readings every 16 ms, with a little hand shake on the other axes. Returns every
// putt the detector fired, with when.
function stroke({ back = 120, through = 300, axis = 1, dir = 1, backMs = 400, throughMs = 300, shake = 6, twitch = 0 } = {}) {
  const d = new PuttStroke();
  const fired = [];
  let t = 1000;
  d.start(t);
  const feed = (rate) => {
    t += 16;
    const r = [Math.sin(t * 0.05) * shake, Math.cos(t * 0.07) * shake, Math.sin(t * 0.03) * shake];
    r[axis] = rate;
    const out = d.add({ t, r });
    if (out) fired.push({ ...out, t });
  };
  for (let i = 0; i < 10; i++) feed(Math.sin(i) * 4); // holding still, more or less
  if (twitch) for (let i = 0; i < 3; i++) feed(-dir * twitch); // a nervous twitch the wrong way first
  const half = (ms, peak, sign) => {
    const n = Math.round(ms / 16);
    for (let i = 0; i <= n; i++) feed(sign * peak * Math.sin((Math.PI * i) / n));
  };
  half(backMs, back, dir); // back…
  half(throughMs, through, -dir); // …and through
  for (let i = 0; i < 10; i++) feed(-dir * 10); // follow-through, settling
  return { fired, d };
}

test("a putting stroke fires one putt, at the fastest point of the swing through", () => {
  const { fired } = stroke();
  assert.equal(fired.length, 1);
  // The peak was 300 °/s: the power says so.
  const expected = 0.02 + 0.98 * ((300 - 40) / (560 - 40));
  assert.ok(Math.abs(fired[0].power - expected) < 0.06, `power ${fired[0].power} vs ${expected}`);
});

test("a harder swing putts harder, a gentle one softly", () => {
  const soft = stroke({ through: 90 }).fired[0].power;
  const mid = stroke({ through: 250 }).fired[0].power;
  const hard = stroke({ through: 700 }).fired[0].power;
  assert.ok(soft < mid && mid < hard, `${soft} < ${mid} < ${hard}`);
  assert.ok(soft < 0.15);
  assert.equal(hard, 1);
});

test("it works whichever way the phone is held (any axis, either direction)", () => {
  for (const axis of [0, 1, 2]) {
    for (const dir of [1, -1]) {
      const { fired } = stroke({ axis, dir });
      assert.equal(fired.length, 1, `axis ${axis} dir ${dir}`);
    }
  }
});

test("the backswing never fires the putt, even after a twitch the other way", () => {
  const { fired } = stroke({ twitch: 60 });
  assert.equal(fired.length, 1);
  const { fired: plain } = stroke();
  // Same stroke, same moment of impact (give or take a reading).
  assert.ok(Math.abs(fired[0].power - plain[0].power) < 0.06);
});

test("holding the phone still, or only a backswing, putts nothing", () => {
  const d = new PuttStroke();
  d.start(0);
  let fired = 0;
  for (let t = 16; t < 3000; t += 16) if (d.add({ t, r: [Math.sin(t) * 8, Math.cos(t) * 8, 3] })) fired++;
  assert.equal(fired, 0);
  const { fired: none } = stroke({ through: 20 }); // came back too slowly to be a swing
  assert.equal(none.length, 0);
});

test("pulling back: further is harder, a tiny drag or a drag up is nothing", () => {
  const pull = (dy) => {
    const p = new PullBack();
    p.start(100, 50, 300);
    p.move(100, 50 + dy);
    return p.finish();
  };
  assert.equal(pull(5), null);
  assert.equal(pull(-120), null);
  const a = pull(60).power, b = pull(150).power;
  assert.ok(a < b);
  assert.equal(pull(400).power, 1);
});

test("the power meter sweeps up and back down", () => {
  assert.equal(powerMeter(0), 0);
  assert.equal(powerMeter(800), 1);
  assert.ok(Math.abs(powerMeter(400) - 0.5) < 1e-9);
  assert.ok(Math.abs(powerMeter(1200) - 0.5) < 1e-9);
});
