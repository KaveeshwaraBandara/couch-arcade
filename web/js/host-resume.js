// Lets the host page be reloaded without losing the race. Every second the host saves the race to
// sessionStorage (it lives as long as the browser tab); after a reload with the same ?room= it
// puts everything back. Phones stay connected to the relay the whole time, and the relay
// re-announces them to the returning host, so nobody has to scan again.
import { trackById } from "./sim/tracks/index.js";

const KEY = "ca-host-resume";
const MAX_AGE = 10 * 60 * 1000; // older than this (the relay has closed the room by then): start fresh

export function saveRace(race, room, extra = {}, storage = globalThis.sessionStorage) {
  const data = {
    v: 1,
    room,
    savedAt: Date.now(),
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
    ...extra,
  };
  try { storage?.setItem(KEY, JSON.stringify(data)); } catch {}
}

// The saved race for this room, or null.
export function loadSaved(room, storage = globalThis.sessionStorage, now = Date.now()) {
  try {
    const data = JSON.parse(storage?.getItem(KEY) || "null");
    if (!data || data.v !== 1 || data.room !== room || now - data.savedAt > MAX_AGE) return null;
    return data;
  } catch {
    return null;
  }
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
