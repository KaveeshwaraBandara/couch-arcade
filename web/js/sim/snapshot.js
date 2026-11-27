// Snapshots: what the host sends remote screens 15 times a second, and turning them back into a
// race the renderer can draw.
//
// To keep messages small, the host sends a FULL snapshot once a second (and whenever a new screen
// joins) and DELTAS in between: only the cars whose moving parts changed, plus anything else that
// changed. Every message has a sequence number; a delta names the one it builds on (`base`). A
// screen that missed one, or joined mid-stream, ignores deltas until the next full snapshot.
//
//   full:  { t:"state", k:"f", seq, ts, tr, ph, cd, tm, cars: [[pid, ...static, ...moving]], ib, oil, rk, rec?, ev? }
//   delta: { t:"state", k:"d", seq, base, ts, ph, cd, tm, cars: [[pid, ...moving]], add?, gone?, tr?, ib?, oil?, rk?, rec?, ev? }
//
// `ts` is the host's clock (ms) when it was sent; remote screens use it to play back smoothly.
import { createRace } from "./physics.js";
import { trackById } from "./tracks/index.js";
import { driftLevel } from "./driving.js";
import { ITEMS } from "./constants.js";
import { standings } from "./laps.js";

const MAX_EVENTS = 24; // per message; anything beyond this is cosmetic and can be dropped
const KINDS = ["phone", "keys", "bot"];

// On/off things about a car, packed into one number.
const F = { finished: 1, boost: 2, connected: 4, ready: 8, sliding: 16, offRoad: 32, slip: 64, shield: 128, spin: 256, magnet: 512 };

// Static: name, colour, car shape, kind. Only sent when a car is new or one of these changes.
const carStatic = (c) => [c.name, c.color, c.model, KINDS.indexOf(c.kind ?? "phone")];

// Moving: position, heading, lap, flags, place, finish time, speed, layer, drift charge, item,
// magnet target, best lap. Rounded so unchanged values compare equal.
function carMoving(c, place) {
  const flags = (c.finished ? F.finished : 0) | (c.boostLeft > 0 ? F.boost : 0) | (c.connected ? F.connected : 0)
    | (c.ready ? F.ready : 0) | (c.sliding ? F.sliding : 0) | (c.offRoad ? F.offRoad : 0) | (c.slipBonus > 0 ? F.slip : 0)
    | (c.shield > 0 ? F.shield : 0) | (c.spin > 0 ? F.spin : 0) | (c.magnet > 0 ? F.magnet : 0);
  return [
    Math.round(c.x), Math.round(c.y), Math.round(c.a * 100) / 100, Math.max(0, c.lap), flags, place,
    Math.round(c.finishTime * 10) / 10, Math.round(c.v), c.layer ?? 0, driftLevel(c),
    c.item ? ITEMS.indexOf(c.item) + 1 : 0, c.magnet > 0 && c.magnetTarget ? c.magnetTarget : 0,
    Math.round((c.bestLap ?? 0) * 100) / 100,
  ];
}

// Everything a screen needs, in plain arrays, ready to compare with the last one sent.
function capture(race) {
  const order = standings(race).map((c) => c.pid);
  const cars = new Map();
  for (const c of race.cars.values()) cars.set(c.pid, { st: carStatic(c), mv: carMoving(c, order.indexOf(c.pid) + 1) });
  return {
    tr: race.track.id,
    lk: race.look ? [race.look.time, race.look.rain ? 1 : 0, race.look.view === "2d" ? 2 : 3] : null, // view (3D or 2D), sky and weather
    ph: race.phase,
    cd: Math.ceil(race.countdown),
    tm: Math.round(race.time * 10) / 10,
    cars,
    ib: race.items.boxes.reduce((bits, b, i) => (b.respawn > 0 ? bits : bits | (1 << i)), 0), // boxes that are there
    oil: race.items.oils.map((o) => [Math.round(o.x), Math.round(o.y), o.layer]),
    rk: race.items.rockets.map((r) => [Math.round(r.x), Math.round(r.y), Math.round(r.a * 100) / 100, r.layer]),
    // The track's best lap: only needed for the results screen.
    rec: race.phase === "results" && race.record ? [Math.round(race.record.time * 100) / 100, race.record.name, race.record.isNew ? 1 : 0] : null,
    // Every lap time, for the results screen only (not needed while racing).
    lt: race.phase === "results" ? Object.fromEntries([...race.cars.values()].map((c) => [c.pid, (c.lapTimes ?? []).map((t) => Math.round(t * 10) / 10)])) : null,
  };
}

const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);

function fullMessage(cur, seq, ts) {
  const m = {
    t: "state", k: "f", seq, ts: Math.round(ts), tr: cur.tr, ph: cur.ph, cd: cur.cd, tm: cur.tm,
    cars: [...cur.cars].map(([pid, c]) => [pid, ...c.st, ...c.mv]),
    ib: cur.ib, oil: cur.oil, rk: cur.rk,
  };
  if (cur.rec) m.rec = cur.rec;
  if (cur.lt) m.lt = cur.lt;
  if (cur.lk) m.lk = cur.lk;
  return m;
}

function deltaMessage(prev, cur, seq, ts) {
  const m = { t: "state", k: "d", seq, base: seq - 1, ts: Math.round(ts), ph: cur.ph, cd: cur.cd, tm: cur.tm, cars: [] };
  const add = [], gone = [];
  for (const [pid, c] of cur.cars) {
    const p = prev.cars.get(pid);
    if (!p || !same(p.st, c.st)) add.push([pid, ...c.st, ...c.mv]);
    else if (!same(p.mv, c.mv)) m.cars.push([pid, ...c.mv]);
  }
  for (const pid of prev.cars.keys()) if (!cur.cars.has(pid)) gone.push(pid);
  if (add.length) m.add = add;
  if (gone.length) m.gone = gone;
  if (cur.tr !== prev.tr) m.tr = cur.tr;
  if (!same(cur.lk, prev.lk)) m.lk = cur.lk ?? 0;
  if (cur.ib !== prev.ib) m.ib = cur.ib;
  if (!same(cur.oil, prev.oil)) m.oil = cur.oil;
  if (!same(cur.rk, prev.rk)) m.rk = cur.rk;
  if (!same(cur.rec, prev.rec)) m.rec = cur.rec ?? 0;
  if (!same(cur.lt, prev.lt)) m.lt = cur.lt ?? 0;
  return m;
}

// The host's side: turns the race into the next message to send.
export class SnapshotEncoder {
  constructor({ fullEvery = 1000 } = {}) {
    this.fullEvery = fullEvery; // ms between full snapshots
    this.seq = 0;
    this.prev = null;
    this.lastFullAt = -Infinity;
  }

  // Makes the next message a full snapshot (for example when a new screen joins).
  forceFull() {
    this.prev = null;
  }

  encode(race, events = [], ts = 0) {
    const cur = capture(race);
    const seq = ++this.seq;
    let m;
    if (!this.prev || ts - this.lastFullAt >= this.fullEvery) {
      m = fullMessage(cur, seq, ts);
      this.lastFullAt = ts;
    } else {
      m = deltaMessage(this.prev, cur, seq, ts);
    }
    if (events.length) m.ev = events.slice(-MAX_EVENTS).map(encodeEvent);
    this.prev = cur;
    return m;
  }
}

// The screen's side: keeps the latest state and applies each message to it.
export class SnapshotDecoder {
  constructor() {
    this.state = null; // same shape as capture()
    this.seq = null;
  }

  // Returns the race after this message, or null if it can't be used yet (a delta we can't
  // place: we just joined, or missed one). A full snapshot always works.
  apply(m) {
    if (m.k !== "d") {
      this.state = stateFromFull(m);
    } else {
      if (!this.state || m.base !== this.seq) return null;
      const s = this.state;
      const cars = new Map(s.cars);
      for (const pid of m.gone ?? []) cars.delete(pid);
      for (const row of m.add ?? []) cars.set(row[0], { st: row.slice(1, 5), mv: row.slice(5) });
      for (const row of m.cars) {
        const c = cars.get(row[0]);
        if (c) cars.set(row[0], { st: c.st, mv: row.slice(1) });
      }
      this.state = {
        tr: m.tr ?? s.tr, ph: m.ph, cd: m.cd, tm: m.tm, cars,
        ib: m.ib ?? s.ib, oil: m.oil ?? s.oil, rk: m.rk ?? s.rk,
        rec: m.rec === undefined ? s.rec : m.rec || null,
        lt: m.lt === undefined ? s.lt : m.lt || null,
        lk: m.lk === undefined ? s.lk : m.lk || null,
      };
    }
    this.seq = m.seq;
    return raceFromState(this.state);
  }
}

function stateFromFull(m) {
  const cars = new Map();
  for (const row of m.cars) cars.set(row[0], { st: row.slice(1, 5), mv: row.slice(5) });
  return { tr: m.tr, ph: m.ph, cd: m.cd, tm: m.tm, cars, ib: m.ib, oil: m.oil ?? [], rk: m.rk ?? [], rec: m.rec ?? null, lt: m.lt ?? null, lk: m.lk ?? null };
}

function raceFromState(s) {
  const race = createRace(trackById(s.tr));
  race.phase = s.ph;
  race.countdown = s.cd;
  race.time = s.tm;
  for (const [pid, { st, mv }] of s.cars) {
    const [name, color, model, kind] = st;
    const [x, y, a, lap, flags, place, finishTime, v, layer, drift, item, magnetTarget, bestLap] = mv;
    race.cars.set(pid, {
      pid, name, color, model, kind: KINDS[kind] ?? "phone", x, y, a, lap, place, finishTime, v, layer,
      finished: !!(flags & F.finished), boostLeft: flags & F.boost ? 1 : 0, connected: !!(flags & F.connected),
      ready: !!(flags & F.ready), sliding: !!(flags & F.sliding), offRoad: !!(flags & F.offRoad), slipping: !!(flags & F.slip),
      shield: flags & F.shield ? 1 : 0, spin: flags & F.spin ? 1 : 0, magnet: flags & F.magnet ? 1 : 0,
      drifting: drift > 0, driftCharge: drift, item: item ? ITEMS[item - 1] : null, magnetTarget: magnetTarget || null,
      bestLap, lapTimes: s.lt?.[pid] ?? [],
      progress: -place, // makes standings() keep the host's order
    });
  }
  race.look = s.lk ? { time: s.lk[0], rain: !!s.lk[1], view: s.lk[2] === 2 ? "2d" : "3d" } : null;
  race.record = s.rec ? { time: s.rec[0], name: s.rec[1], isNew: !!s.rec[2] } : null;
  race.items.boxes.forEach((b, i) => { b.respawn = (s.ib ?? -1) & (1 << i) ? 0 : 1; });
  race.items.oils = s.oil.map(([x, y, layer]) => ({ x, y, layer }));
  race.items.rockets = s.rk.map(([x, y, a, layer]) => ({ x, y, a, layer }));
  return race;
}

// A single full snapshot, and reading one back (handy in tests and for one-off use).
export function snapshot(race, events = [], ts = 0) {
  const m = fullMessage(capture(race), 0, ts);
  if (events.length) m.ev = events.slice(-MAX_EVENTS).map(encodeEvent);
  return m;
}

export function fromSnapshot(m) {
  return raceFromState(stateFromFull(m));
}

// Events travel as short arrays: [kind letter, pid, ...details].
function encodeEvent(e) {
  switch (e.kind) {
    case "bump": return ["b", e.pid, e.other, Math.round(e.x), Math.round(e.y), Math.round(e.power * 100) / 100];
    case "wall": return ["w", e.pid, Math.round(e.x), Math.round(e.y), Math.round(e.power * 100) / 100];
    case "boost": return ["B", e.pid];
    case "driftBoost": return ["d", e.pid, e.level];
    case "itemPick": return ["i", e.pid, ITEMS.indexOf(e.item), Math.round(e.x), Math.round(e.y)];
    case "itemUse": return ["u", e.pid, ITEMS.indexOf(e.item)];
    case "spinOut": return ["s", e.pid];
    case "shieldBlock": return ["h", e.pid];
    case "rocketBoom": return ["r", e.pid, Math.round(e.x), Math.round(e.y)];
    case "lap": return ["l", e.pid, e.lap];
    case "finish": return ["f", e.pid, e.place];
    default: return ["?", e.pid];
  }
}

export function eventsFromSnapshot(s) {
  return (s.ev || []).map((e) => {
    switch (e[0]) {
      case "b": return { kind: "bump", pid: e[1], other: e[2], x: e[3], y: e[4], power: e[5] };
      case "w": return { kind: "wall", pid: e[1], x: e[2], y: e[3], power: e[4] };
      case "B": return { kind: "boost", pid: e[1] };
      case "d": return { kind: "driftBoost", pid: e[1], level: e[2] };
      case "i": return { kind: "itemPick", pid: e[1], item: ITEMS[e[2]], x: e[3], y: e[4] };
      case "u": return { kind: "itemUse", pid: e[1], item: ITEMS[e[2]] };
      case "s": return { kind: "spinOut", pid: e[1] };
      case "h": return { kind: "shieldBlock", pid: e[1] };
      case "r": return { kind: "rocketBoom", pid: e[1], x: e[2], y: e[3] };
      case "l": return { kind: "lap", pid: e[1], lap: e[2] };
      case "f": return { kind: "finish", pid: e[1], place: e[2] };
      default: return { kind: "unknown", pid: e[1] };
    }
  });
}
