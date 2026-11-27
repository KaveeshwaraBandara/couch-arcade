// Delta snapshots: applying the stream of full + delta messages always rebuilds exactly what a
// full snapshot of the same moment would show.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRace, addCar, removeCar, startCountdown, backToLobby, step, autopilotSteer, fillGrid, pickCar, setTrack, trackById,
} from "../../web/js/sim/index.js";
import { SnapshotEncoder, SnapshotDecoder, snapshot, fromSnapshot } from "../../web/js/sim/snapshot.js";
import { seededRandom } from "../../web/js/sim/random.js";

// A race object reduced to plain data, for comparing.
const plain = (race) => JSON.parse(JSON.stringify({
  ...race, track: race.track.id, cars: [...race.cars.values()], votes: undefined, events: undefined, rand: undefined,
}));

// Runs a whole session (lobby changes, a race with bots and items, results, back to lobby),
// sending a message every 4 physics steps (15 per second). `each(msg, race)` sees every message.
function session(each) {
  const race = createRace();
  race.rand = seededRandom(3);
  const enc = new SnapshotEncoder();
  let ms = 0;
  const send = () => each(enc.encode(race, race.events.slice(), ms), race);
  addCar(race, "a", "Ada");
  send();
  addCar(race, "b", "Bo"); ms += 67; send();
  pickCar(race, "b", { color: 6, model: 2 }); ms += 67; send();
  setTrack(race, trackById("figure8")); ms += 67; send();
  fillGrid(race, addCar, 5, "hard");
  startCountdown(race);
  for (let i = 0; race.phase !== "results" && i < 60 * 120; i++) {
    for (const c of race.cars.values()) if (c.kind !== "bot") c.steer = autopilotSteer(race, c);
    step(race, 1 / 60);
    ms += 1000 / 60;
    if (i % 4 === 0) send();
    if (i === 600) removeCar(race, "b"); // drops out mid-race
  }
  send();
  backToLobby(race); ms += 67; send();
}

test("applying deltas reproduces full snapshots at every step", () => {
  const dec = new SnapshotDecoder();
  let fulls = 0, deltas = 0;
  session((msg, race) => {
    msg.k === "f" ? fulls++ : deltas++;
    const fromStream = dec.apply(JSON.parse(JSON.stringify(msg)));
    const fromFull = fromSnapshot(JSON.parse(JSON.stringify(snapshot(race))));
    assert.deepEqual(plain(fromStream), plain(fromFull), `seq ${msg.seq} (${msg.k})`);
  });
  assert.ok(fulls > 5 && deltas > fulls * 5, `${fulls} full, ${deltas} deltas`);
});

test("deltas are smaller than full snapshots", () => {
  let fullBytes = 0, fulls = 0, deltaBytes = 0, deltas = 0;
  session((msg) => {
    const n = JSON.stringify(msg).length;
    if (msg.k === "f") { fullBytes += n; fulls++; } else { deltaBytes += n; deltas++; }
  });
  assert.ok(deltaBytes / deltas < (fullBytes / fulls) * 0.8, `delta ${Math.round(deltaBytes / deltas)} B vs full ${Math.round(fullBytes / fulls)} B`);
});

test("a screen that joins mid-stream waits for the next full snapshot", () => {
  const msgs = [];
  session((msg) => msgs.push(JSON.parse(JSON.stringify(msg))));
  const firstDelta = msgs.findIndex((m, i) => i > 10 && m.k === "d");
  const dec = new SnapshotDecoder();
  const results = msgs.slice(firstDelta).map((m) => dec.apply(m));
  const firstFull = msgs.slice(firstDelta).findIndex((m) => m.k === "f");
  assert.ok(firstFull > 0);
  assert.ok(results.slice(0, firstFull).every((r) => r === null), "deltas before the first full are ignored");
  assert.ok(results.slice(firstFull).every((r) => r !== null), "and everything after works");
});

test("a missed delta is noticed, and the next full snapshot recovers", () => {
  const msgs = [];
  session((msg) => msgs.push(JSON.parse(JSON.stringify(msg))));
  const dec = new SnapshotDecoder();
  let skipped = false, nulls = 0, recovered = false;
  for (const m of msgs) {
    if (!skipped && m.k === "d" && m.seq > 20) { skipped = true; continue; } // lost on the way
    const r = dec.apply(m);
    if (skipped && r === null) nulls++;
    if (skipped && nulls && r && m.k === "f") recovered = true;
  }
  assert.ok(nulls > 0, "the gap was detected");
  assert.ok(recovered);
});

test("a new screen can ask for a full snapshot straight away", () => {
  const race = createRace();
  addCar(race, "a", "Ada");
  const enc = new SnapshotEncoder();
  assert.equal(enc.encode(race, [], 0).k, "f");
  assert.equal(enc.encode(race, [], 67).k, "d");
  enc.forceFull();
  assert.equal(enc.encode(race, [], 133).k, "f");
});
