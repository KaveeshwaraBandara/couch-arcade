// Snapshots: the small message the host sends to remote screens (~15 times a second),
// and turning one back into a race object that the renderer can draw.
import { createRace } from "./physics.js";
import { trackById } from "./tracks/index.js";
import { driftLevel } from "./driving.js";
import { standings } from "./laps.js";

const MAX_EVENTS = 24; // per snapshot; anything beyond this is cosmetic and can be dropped

// Car fields, in order: pid, name, color, x, y, angle, lap, finished, boosting, connected,
// place, finishTime, speed, sliding, offRoad, car model, ready, layer (1 = on the bridge),
// drift charge (0 none, 1 drifting, 2-4 mini-boost level 1-3 ready), slipstreaming.
export function snapshot(race, events = []) {
  const order = standings(race).map((c) => c.pid);
  const s = {
    t: "state",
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
    ]),
  };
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
      progress: -c[10], // makes standings() keep the host's order
    });
  }
  return race;
}

// Events travel as short arrays: [kind letter, pid, ...details].
function encodeEvent(e) {
  switch (e.kind) {
    case "bump": return ["b", e.pid, e.other, Math.round(e.x), Math.round(e.y), Math.round(e.power * 100) / 100];
    case "boost": return ["B", e.pid];
    case "driftBoost": return ["d", e.pid, e.level];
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
      case "l": return { kind: "lap", pid: e[1], lap: e[2] };
      case "f": return { kind: "finish", pid: e[1], place: e[2] };
      default: return { kind: "unknown", pid: e[1] };
    }
  });
}
