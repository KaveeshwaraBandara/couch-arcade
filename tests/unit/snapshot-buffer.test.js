// The remote screen's interpolation buffer: smooth playback despite jittery delivery.
import { test } from "node:test";
import assert from "node:assert/strict";
import { SnapshotBuffer } from "../../web/js/snapshot-buffer.js";
import { seededRandom } from "../../web/js/sim/random.js";

// A car moving right at 300 units/s; the host sends a snapshot every 1000/15 ms.
const raceAt = (ms) => ({ phase: "racing", cars: new Map([["a", { pid: "a", x: (ms / 1000) * 300, y: 0, a: 0, v: 300 }]]) });

// Feeds snapshots sent at host times 0..duration, arriving after `latency` + random jitter
// (our clock = host clock + 5000). Samples the buffer at 60 fps. Returns the samples.
function play({ duration = 3000, latency = 40, jitter = 0, seed = 1, stopAt = Infinity } = {}) {
  const rand = seededRandom(seed);
  const buf = new SnapshotBuffer();
  const sends = [];
  for (let ts = 0; ts <= duration; ts += 1000 / 15) {
    if (ts > stopAt) break;
    sends.push({ ts, arrive: ts + 5000 + latency + rand() * jitter });
  }
  sends.sort((p, q) => p.arrive - q.arrive);
  const samples = [];
  let i = 0;
  for (let now = 5000; now <= 5000 + duration + 600; now += 1000 / 60) {
    while (i < sends.length && sends[i].arrive <= now) {
      const s = sends[i++];
      buf.push(raceAt(s.ts), s.ts, s.arrive, [{ kind: "tick", ts: s.ts }]);
    }
    const out = buf.sample(now);
    if (out.race) samples.push({ now, x: out.race.cars.get("a").x, ...out });
  }
  return { buf, samples };
}

test("playback is smooth: the car moves forward a steady amount each frame", () => {
  const { samples } = play({ jitter: 60 });
  // From one second in until the host stops sending (after that it's the "late" test's job).
  const steady = samples.filter((s) => s.now > 6000 && s.now < 5000 + 3000);
  const steps = steady.slice(1).map((s, i) => s.x - steady[i].x);
  const expected = 300 / 60;
  for (const step of steps) assert.ok(Math.abs(step - expected) < expected * 0.5, `step ${step.toFixed(2)}`);
  assert.ok(steady.every((s) => s.state === "live"));
});

test("the delay grows with jitter and stays small on a clean connection", () => {
  const clean = play({ jitter: 0 }).buf.delay;
  const jittery = play({ jitter: 150 }).buf.delay;
  assert.ok(clean < 90, `clean ${clean.toFixed(0)} ms`);
  assert.ok(jittery > clean + 60, `jittery ${jittery.toFixed(0)} ms`);
  assert.ok(jittery <= 300);
});

test("a late packet is bridged by carrying the car forward, then it holds still", () => {
  const { samples } = play({ jitter: 0, stopAt: 1500 });
  const late = samples.filter((s) => s.state === "late");
  const stalled = samples.filter((s) => s.state === "stalled");
  assert.ok(late.length > 3, "extrapolated for a few frames");
  assert.ok(stalled.length > 3, "then stopped guessing");
  const lastLive = samples.filter((s) => s.state === "live").at(-1).x;
  assert.ok(late.at(-1).x > lastLive, "kept moving forward while late");
  assert.ok(stalled.every((s) => s.x === stalled[0].x), "frozen when stalled");
  const steps = samples.slice(1).map((s, i) => s.x - samples[i].x);
  assert.ok(steps.every((d) => d >= 0), "never jumps backwards, even when the stream stops");
});

test("events play once each, in order, when playback reaches them", () => {
  const { samples } = play({ jitter: 80 });
  const ticks = samples.flatMap((s) => s.events.map((e) => e.ts));
  assert.deepEqual(ticks, [...ticks].sort((a, b) => a - b));
  assert.equal(new Set(ticks).size, ticks.length, "no repeats");
  assert.ok(ticks.length >= 40);
});

test("if the host's clock jumps back (its page reloaded), playback starts afresh instead of freezing", () => {
  const buf = new SnapshotBuffer();
  for (let ts = 50000; ts <= 52000; ts += 67) buf.push(raceAt(ts), ts, ts + 100);
  buf.sample(52100);
  // The host restarts: its clock begins again near zero.
  for (let ts = 0; ts <= 1000; ts += 67) buf.push(raceAt(ts), ts, 53000 + ts);
  const out = buf.sample(54000);
  assert.ok(out.race, "still showing the race");
  assert.ok(out.race.cars.get("a").x < 300, "showing the new stream, not the old one");
});
