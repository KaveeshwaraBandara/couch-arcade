// Catch-up: cars far behind the leader get a little extra top speed, so a party race stays close.
// The host picks off / low / high in the lobby (race.settings.catchUp).
import { CATCH_UP, CATCH_UP_FULL_GAP } from "./constants.js";

export function catchUpBonus(race, car) {
  const most = CATCH_UP[race.settings?.catchUp] ?? 0;
  if (!most || car.finished) return 0;
  let lead = -Infinity;
  for (const c of race.cars.values()) if (c.connected) lead = Math.max(lead, c.progress);
  const lapsBehind = (lead - car.progress) / race.track.n;
  return most * Math.min(1, Math.max(0, lapsBehind / CATCH_UP_FULL_GAP));
}
