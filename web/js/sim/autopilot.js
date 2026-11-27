// A simple driver that steers toward a point further along the centerline.
// Used by tests (and later by AI drivers).

// Returns a steering value from -1 (full left) to 1 (full right).
export function autopilotSteer(race, car, lookahead = 18) {
  const { points, n, nearestIndex } = race.track;
  const near = nearestIndex(car.x, car.y, car.idx);
  const target = points[(near.idx + lookahead) % n];
  const want = Math.atan2(target[1] - car.y, target[0] - car.x);
  let diff = want - car.a;
  while (diff > Math.PI) diff -= Math.PI * 2;
  while (diff < -Math.PI) diff += Math.PI * 2;
  return Math.max(-1, Math.min(1, diff * 2.5));
}
