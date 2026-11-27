// Lobby rules: picking a colour and car, and getting ready. The host decides, so two players
// can never end up with the same colour.
import { COLORS, CAR_MODELS } from "./constants.js";

// Colours already used by cars other than `pid`.
export function takenColors(race, pid) {
  return [...race.cars.values()].filter((c) => c.pid !== pid).map((c) => c.color);
}

// A player asks for a colour and car shape. Returns true if anything changed.
// Only allowed in the lobby; a colour someone else has is refused (the car keeps its old one).
export function pickCar(race, pid, { color, model } = {}) {
  const car = race.cars.get(pid);
  if (!car || race.phase !== "lobby" || car.ready) return false;
  let changed = false;
  if (Number.isInteger(color) && color >= 0 && color < COLORS.length && color !== car.color) {
    if (!takenColors(race, pid).includes(color)) { car.color = color; changed = true; }
  }
  if (Number.isInteger(model) && model >= 0 && model < CAR_MODELS && model !== car.model) {
    car.model = model;
    changed = true;
  }
  return changed;
}

export function setReady(race, pid, on) {
  const car = race.cars.get(pid);
  if (!car || race.phase !== "lobby") return false;
  car.ready = !!on;
  return true;
}

// Players who need to tap Ready: connected phones (isPhone tells them apart from keyboard players).
export function readyCount(race, isPhone) {
  const players = [...race.cars.values()].filter((c) => c.connected && isPhone(c.pid));
  return { ready: players.filter((c) => c.ready).length, total: players.length };
}

// True when there's at least one phone player and every one of them is ready.
export function everyoneReady(race, isPhone) {
  const { ready, total } = readyCount(race, isPhone);
  return total > 0 && ready === total;
}
