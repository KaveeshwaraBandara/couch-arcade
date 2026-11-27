// Saving and restoring a race, so the host page can be reloaded mid-game (see web/js/host-resume.js).
import { trackById } from "../../sim/tracks/index.js";

export function serializeRace(race) {
  return {
    track: race.track.id,
    phase: race.phase,
    countdown: race.countdown,
    time: race.time,
    finishOrder: race.finishOrder,
    settings: race.settings,
    record: race.record ?? null,
    votes: [...race.votes],
    items: race.items,
    cars: [...race.cars.values()],
  };
}

// Puts a saved race back into `race`. Phone players start as disconnected until the relay tells
// us they're still here (a moment after we reconnect).
export function restoreRace(race, data) {
  race.track = trackById(data.track);
  race.phase = data.phase;
  race.countdown = data.countdown;
  race.time = data.time;
  race.finishOrder = data.finishOrder ?? [];
  Object.assign(race.settings, data.settings); // the same object the lobby's settings menus use
  race.record = data.record;
  race.votes = new Map(data.votes ?? []);
  if (data.items) race.items = data.items;
  race.cars = new Map();
  for (const car of data.cars ?? []) {
    race.cars.set(car.pid, { ...car, connected: car.kind !== "phone" });
  }
  return race;
}
