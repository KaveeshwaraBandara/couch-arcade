// Lap counting and race order, from how far along the centerline each car has travelled.
import { LAPS } from "./constants.js";

// Moves car.progress by how many centerline samples the car moved, and handles laps and finishing.
// `progress` starts just below 0 on the grid; crossing the start line makes it 0 (lap 1 begins).
export function updateProgress(race, car) {
  const { n, nearestIndex } = race.track;
  const near = nearestIndex(car.x, car.y, car.idx);
  let delta = near.idx - car.idx;
  if (delta > n / 2) delta -= n;
  if (delta < -n / 2) delta += n;
  car.idx = near.idx;
  car.progress += delta;

  const lap = Math.floor(car.progress / n) + 1; // 1 after crossing the line once
  if (lap > car.lap && car.progress >= 0) {
    car.lap = lap;
    if (car.lap > LAPS && !car.finished) {
      car.finished = true;
      car.finishTime = race.time;
      race.finishOrder.push(car.pid);
      race.events.push({ pid: car.pid, kind: "finish", place: race.finishOrder.length });
    } else if (car.lap > 1) {
      race.events.push({ pid: car.pid, kind: "lap", lap: car.lap });
    }
  }
}

// Cars in race order: finished cars by time, then everyone else by distance travelled.
export function standings(race) {
  return [...race.cars.values()].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progress - a.progress;
  });
}

export function formatTime(t) {
  const m = Math.floor(t / 60), s = (t % 60).toFixed(1);
  return m ? `${m}:${s.padStart(4, "0")}` : `${s}s`;
}
