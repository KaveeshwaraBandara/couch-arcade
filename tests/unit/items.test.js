// Power-ups: item boxes, shield, oil slick, homing rocket and magnet.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createRace, addCar, startCountdown, step, autopilotSteer, rollItem, ITEM_RESPAWN, SPIN_TIME, SHIELD_TIME,
} from "../../web/js/sim/index.js";
import { updateItems, createItems, magnetPull } from "../../web/js/sim/items.js";
import { seededRandom } from "../../web/js/sim/random.js";

const DT = 1 / 60;

function racing(n = 2) {
  const race = createRace();
  for (let i = 0; i < n; i++) addCar(race, `p${i}`, `P${i}`);
  startCountdown(race);
  while (race.phase !== "racing") step(race, DT);
  return race;
}

// Drives every car with the autopilot for `seconds`, collecting events.
function drive(race, seconds, each = () => {}) {
  const events = [];
  for (let t = 0; t < seconds; t += DT) {
    for (const c of race.cars.values()) c.steer = autopilotSteer(race, c);
    each();
    step(race, DT);
    events.push(...race.events);
  }
  return events;
}

test("driving through an item box gives one item; the box comes back later", () => {
  const race = racing(1);
  const car = race.cars.get("p0");
  const box = race.items.boxes[0];
  car.x = box.x; car.y = box.y;
  step(race, DT);
  assert.ok(car.item, "got an item");
  assert.equal(race.events.filter((e) => e.kind === "itemPick").length, 1);
  assert.ok(box.respawn > 0, "box is gone for now");
  const first = car.item;
  car.x = race.items.boxes[1].x; car.y = race.items.boxes[1].y;
  step(race, DT);
  assert.equal(car.item, first, "hands full: you keep your item and the box stays");
  assert.equal(race.items.boxes[1].respawn, 0);
  for (let t = 0; t < ITEM_RESPAWN + 0.1; t += DT) updateItems(race, [], DT);
  assert.equal(box.respawn, 0, "back again");
});

test("leaders never get rockets; cars at the back get more of them", () => {
  const race = racing(4);
  const order = [...race.cars.values()];
  order.forEach((c, i) => { c.progress = 1000 - i * 100; }); // p0 leads, p3 is last
  const rand = seededRandom(42);
  const count = (car) => {
    const n = {};
    for (let i = 0; i < 400; i++) { const it = rollItem(race, car, rand); n[it] = (n[it] ?? 0) + 1; }
    return n;
  };
  const leader = count(order[0]), last = count(order[3]);
  assert.equal(leader.rocket ?? 0, 0);
  assert.ok((last.rocket ?? 0) > 100, `last place got ${last.rocket} rockets in 400`);
  assert.ok((leader.oil ?? 0) > (last.oil ?? 0));
});

test("a shield blocks one hit, then it's gone", () => {
  const race = racing(1);
  const car = race.cars.get("p0");
  car.item = "shield";
  car.wantUse = true;
  step(race, DT);
  assert.ok(car.shield > SHIELD_TIME - 0.1);
  race.items.oils.push({ x: car.x, y: car.y, layer: car.layer, life: 5, owner: "x", safe: 0 });
  step(race, DT);
  assert.equal(car.shield, 0);
  assert.equal(car.spin, 0, "no spin-out: the shield took it");
  assert.equal(race.items.oils.length, 0, "the slick is used up");
});

test("oil: the car that dropped it is safe for a moment; the next car over it spins out", () => {
  const race = racing(2);
  const [a, b] = [...race.cars.values()];
  a.item = "oil";
  a.wantUse = true;
  step(race, DT);
  const oil = race.items.oils[0];
  assert.ok(oil, "oil dropped");
  a.x = oil.x; a.y = oil.y; // reverse straight onto it
  step(race, DT);
  assert.equal(a.spin, 0, "own oil, just dropped: safe");
  b.v = 300;
  b.x = oil.x; b.y = oil.y;
  step(race, DT);
  assert.ok(b.spin > 0, "spun out");
  assert.ok(b.v < 200, "and slowed right down");
  // A spin is one full turn: the car ends up facing the way it was.
  const before = b.a;
  for (let t = 0; t < SPIN_TIME + 0.05; t += DT) { b.steer = 0; step(race, DT); }
  assert.equal(b.spin, 0);
  assert.ok(Math.abs(Math.cos(b.a - before) - 1) < 0.2, "back facing forwards");
});

// A tiny world for rocket tests: one straight, flat track, no bridge.
function rocketWorld() {
  const track = { itemSpots: [], layerAt: () => 0, nearestIndex: () => ({ idx: 0, dist: 0 }) };
  const shooter = { pid: "s", x: 100, y: 300, a: 0, v: 300, layer: 0, connected: true, finished: false };
  const target = { pid: "t", x: 400, y: 300, a: 0, v: 300, layer: 0, connected: true, finished: false, shield: 0, spin: 0 };
  const race = { track, events: [], cars: new Map([["s", shooter], ["t", target]]), items: createItems(track) };
  race.items.rockets.push({ x: 130, y: 300, a: 0, idx: 0, layer: 0, life: 4, owner: "s", target: "t" });
  return { race, shooter, target };
}

test("a rocket catches a car that keeps going straight", () => {
  const { race, target } = rocketWorld();
  let hitAt = null;
  for (let t = 0; t < 2 && hitAt === null; t += DT) {
    target.x += 300 * DT;
    race.events.length = 0;
    updateItems(race, [...race.cars.values()], DT);
    if (target.spin > 0) hitAt = t;
  }
  assert.ok(hitAt !== null && hitAt < 1.6, `hit after ${hitAt}s`); // 270 units back, closing at 180/s
});

test("a sharp turn when the rocket is close (about 0.7 s away) dodges it for good", () => {
  const { race, target } = rocketWorld();
  let dodging = false, survived = 0;
  for (let t = 0; t < 4; t += DT) {
    const r = race.items.rockets[0];
    if (r && Math.hypot(r.x - target.x, r.y - target.y) < 140) dodging = true;
    if (dodging) target.a += 2.8 * DT; // full steering lock
    target.x += Math.cos(target.a) * 300 * DT;
    target.y += Math.sin(target.a) * 300 * DT;
    race.events.length = 0;
    updateItems(race, [...race.cars.values()], DT);
    if (target.spin > 0) break;
    if (dodging) survived += DT;
  }
  assert.ok(dodging, "the rocket got close");
  assert.equal(target.spin, 0, "never hit");
  assert.ok(survived > 2, `dodged for ${survived.toFixed(2)}s`);
});

test("the magnet pulls you toward the car ahead, and lets go when you catch up", () => {
  const race = racing(2);
  const [a, b] = [...race.cars.values()];
  a.progress = 500; b.progress = 400; // a is ahead of b
  b.x = a.x - 300; b.y = a.y;
  b.item = "magnet";
  b.wantUse = true;
  step(race, DT);
  assert.equal(b.magnetTarget, a.pid);
  const before = Math.hypot(a.x - b.x, a.y - b.y);
  magnetPull(race, b, 0.5);
  assert.ok(Math.hypot(a.x - b.x, a.y - b.y) < before - 50);
  b.x = a.x - 10; b.y = a.y;
  magnetPull(race, b, DT);
  assert.equal(b.magnet, 0, "caught up");
});

test("items in a full autopilot race: boxes get used and nothing breaks", () => {
  const race = racing(4);
  const events = drive(race, 40, () => {
    for (const c of race.cars.values()) if (c.item) c.wantUse = true; // use everything at once
  });
  const kinds = new Set(events.map((e) => e.kind));
  assert.ok(kinds.has("itemPick") && kinds.has("itemUse"), [...kinds].join(","));
  for (const c of race.cars.values()) assert.ok(Number.isFinite(c.x) && Number.isFinite(c.y));
});

import { snapshot, fromSnapshot, eventsFromSnapshot } from "../../web/js/sim/index.js";

test("remote screens get items, boxes, oil and rockets through snapshots", () => {
  const race = racing(2);
  const [a, b] = [...race.cars.values()];
  a.item = "rocket";
  b.shield = 3; b.magnet = 1; b.magnetTarget = a.pid;
  race.items.boxes[1].respawn = 2;
  race.items.oils.push({ x: 10.4, y: 20.6, layer: 0, life: 5, owner: "x", safe: 0 });
  race.items.rockets.push({ x: 30, y: 40, a: 1.234, idx: 0, layer: 0, life: 2, owner: a.pid, target: b.pid });
  const wire = JSON.parse(JSON.stringify(snapshot(race, [{ kind: "spinOut", pid: b.pid }, { kind: "itemPick", pid: a.pid, item: "oil", x: 1, y: 2 }])));
  const copy = fromSnapshot(wire);
  assert.equal(copy.cars.get(a.pid).item, "rocket");
  const cb = copy.cars.get(b.pid);
  assert.ok(cb.shield > 0 && cb.magnet > 0 && cb.magnetTarget === a.pid && !(cb.spin > 0));
  assert.equal(copy.items.boxes[0].respawn, 0);
  assert.ok(copy.items.boxes[1].respawn > 0, "collected box stays hidden");
  assert.deepEqual(copy.items.oils, [{ x: 10, y: 21, layer: 0 }]);
  assert.deepEqual(copy.items.rockets, [{ x: 30, y: 40, a: 1.23, layer: 0 }]);
  assert.deepEqual(eventsFromSnapshot(wire).map((e) => e.kind), ["spinOut", "itemPick"]);
});
