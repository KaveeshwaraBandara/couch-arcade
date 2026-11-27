// Snapshots: the small message the host sends to remote screens (~15 times a second),
// and turning one back into a race object that the renderer can draw.
import { createRace } from "./physics.js";
import { trackById } from "./tracks/index.js";
import { driftLevel } from "./driving.js";
import { ITEMS } from "./constants.js";
import { standings } from "./laps.js";

const MAX_EVENTS = 24; // per snapshot; anything beyond this is cosmetic and can be dropped

// Car fields, in order: pid, name, color, x, y, angle, lap, finished, boosting, connected,
// place, finishTime, speed, sliding, offRoad, car model, ready, layer (1 = on the bridge),
// drift charge (0 none, 1 drifting, 2-4 mini-boost level 1-3 ready), slipstreaming,
// held item (0 none, else 1 + its index in ITEMS), effects (1 shield, 2 spinning, 4 magnet),
// magnet target pid (or 0), best lap this race (seconds, 0 = none yet).
// `ts` is the host's clock (ms) when it's sent: remote screens use it to play back smoothly.
export function snapshot(race, events = [], ts = 0) {
  const order = standings(race).map((c) => c.pid);
  const s = {
    t: "state",
    ts: Math.round(ts),
    tr: race.track.id,
    ph: race.phase,
    cd: Math.ceil(race.countdown),
    tm: Math.round(race.time * 10) / 10,
    cars: [...race.cars.values()].map((c) => [
      c.pid, c.name, c.color, Math.round(c.x), Math.round(c.y), Math.round(c.a * 100) / 100,
      Math.max(0, c.lap), c.finished ? 1 : 0, c.boostLeft > 0 ? 1 : 0, c.connected ? 1 : 0,
      order.indexOf(c.pid) + 1, Math.round(c.finishTime * 10) / 10,
      Math.round(c.v), c.sliding ? 1 : 0, c.offRoad ? 1 : 0, c.model, c.ready ? 1 : 0, c.layer,
      driftLevel(c), c.slipBonus > 0 ? 1 : 0,
      c.item ? ITEMS.indexOf(c.item) + 1 : 0,
      (c.shield > 0 ? 1 : 0) | (c.spin > 0 ? 2 : 0) | (c.magnet > 0 ? 4 : 0),
      c.magnet > 0 && c.magnetTarget ? c.magnetTarget : 0,
      Math.round((c.bestLap ?? 0) * 100) / 100,
    ]),
    // Item boxes that are there right now (one bit each), oil slicks and rockets.
    ib: race.items.boxes.reduce((bits, b, i) => (b.respawn > 0 ? bits : bits | (1 << i)), 0),
    oil: race.items.oils.map((o) => [Math.round(o.x), Math.round(o.y), o.layer]),
    rk: race.items.rockets.map((r) => [Math.round(r.x), Math.round(r.y), Math.round(r.a * 100) / 100, r.layer]),
  };
  // The track's best lap (only needed for the results screen).
  if (race.phase === "results" && race.record) s.rec = [Math.round(race.record.time * 100) / 100, race.record.name, race.record.isNew ? 1 : 0];
  if (events.length) s.ev = events.slice(-MAX_EVENTS).map(encodeEvent);
  return s;
}

export function fromSnapshot(s) {
  const race = createRace(trackById(s.tr));
  race.phase = s.ph;
  race.countdown = s.cd;
  race.time = s.tm;
  for (const c of s.cars) {
    race.cars.set(c[0], {
      pid: c[0], name: c[1], color: c[2], x: c[3], y: c[4], a: c[5], lap: c[6],
      finished: !!c[7], boostLeft: c[8] ? 1 : 0, connected: !!c[9], place: c[10], finishTime: c[11],
      v: c[12] ?? 0, sliding: !!c[13], offRoad: !!c[14], model: c[15], ready: !!c[16], layer: c[17] ?? 0,
      drifting: (c[18] ?? 0) > 0, driftCharge: c[18] ?? 0, slipping: !!c[19],
      item: c[20] ? ITEMS[c[20] - 1] : null,
      shield: c[21] & 1 ? 1 : 0, spin: c[21] & 2 ? 1 : 0, magnet: c[21] & 4 ? 1 : 0, magnetTarget: c[22] || null,
      bestLap: c[23] ?? 0,
      progress: -c[10], // makes standings() keep the host's order
    });
  }
  race.record = s.rec ? { time: s.rec[0], name: s.rec[1], isNew: !!s.rec[2] } : null;
  race.items.boxes.forEach((b, i) => { b.respawn = (s.ib ?? -1) & (1 << i) ? 0 : 1; });
  race.items.oils = (s.oil ?? []).map(([x, y, layer]) => ({ x, y, layer }));
  race.items.rockets = (s.rk ?? []).map(([x, y, a, layer]) => ({ x, y, a, layer }));
  return race;
}

// Events travel as short arrays: [kind letter, pid, ...details].
function encodeEvent(e) {
  switch (e.kind) {
    case "bump": return ["b", e.pid, e.other, Math.round(e.x), Math.round(e.y), Math.round(e.power * 100) / 100];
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
