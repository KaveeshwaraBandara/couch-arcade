// Snapshots: the small message the host sends to remote screens (~15 times a second),
// and turning one back into a race object that the renderer can draw.
import { createRace } from "./physics.js";
import { standings } from "./laps.js";

export function snapshot(race) {
  const order = standings(race).map((c) => c.pid);
  return {
    t: "state",
    ph: race.phase,
    cd: Math.ceil(race.countdown),
    tm: Math.round(race.time * 10) / 10,
    cars: [...race.cars.values()].map((c) => [
      c.pid, c.name, c.color, Math.round(c.x), Math.round(c.y), Math.round(c.a * 100) / 100,
      Math.max(0, c.lap), c.finished ? 1 : 0, c.boostLeft > 0 ? 1 : 0, c.connected ? 1 : 0,
      order.indexOf(c.pid) + 1, Math.round(c.finishTime * 10) / 10,
    ]),
  };
}

export function fromSnapshot(s) {
  const race = createRace();
  race.phase = s.ph;
  race.countdown = s.cd;
  race.time = s.tm;
  for (const c of s.cars) {
    race.cars.set(c[0], {
      pid: c[0], name: c[1], color: c[2], x: c[3], y: c[4], a: c[5], lap: c[6],
      finished: !!c[7], boostLeft: c[8] ? 1 : 0, connected: !!c[9], place: c[10], finishTime: c[11],
      progress: -c[10], // makes standings() keep the host's order
    });
  }
  return race;
}
