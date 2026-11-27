// Geometry helpers for drawing a track: where the corners are, and where decorations can go.
// No PixiJS here, so this can be tested in Node.
import { WORLD_W, WORLD_H } from "../sim/constants.js";
import { seededRandom } from "../sim/random.js";

// For each centerline sample: how sharply the road turns there (radians over ±6 samples, + = right turn).
export function turnAmounts(track, span = 6) {
  const out = new Array(track.n);
  for (let i = 0; i < track.n; i++) {
    const [ax, ay] = track.dirAt(i - span + track.n);
    const [bx, by] = track.dirAt(i + span);
    out[i] = Math.atan2(ax * by - ay * bx, ax * bx + ay * by);
  }
  return out;
}

// Distance travelled along the centerline at each sample (for evenly sized kerb blocks).
export function arcLengths(track) {
  const out = [0];
  for (let i = 1; i <= track.n; i++) {
    const a = track.points[i - 1], b = track.points[i % track.n];
    out.push(out[i - 1] + Math.hypot(b[0] - a[0], b[1] - a[1]));
  }
  return out;
}

// Places decorations off the road. Returns [{ kind, x, y, rot, scale }].
// kind: "treeLarge" | "treeSmall" | "tires" | "barrel" | "cone"
export function placeDecorations(track, seed) {
  const rand = seededRandom(seed);
  const items = [];
  const margin = 260; // also decorate around the world edge, which the camera can show
  const HALF_WIDTH = track.halfWidth;
  const clearOf = (x, y, gap) => track.nearestIndex(x, y).dist > HALF_WIDTH + gap;

  // Trees on a jittered grid, well away from the road.
  for (let y = -margin; y < WORLD_H + margin; y += 80) {
    for (let x = -margin; x < WORLD_W + margin; x += 80) {
      const px = x + (rand() - 0.5) * 70, py = y + (rand() - 0.5) * 70;
      if (rand() > 0.42 || !clearOf(px, py, 95)) continue;
      items.push({ kind: rand() < 0.5 ? "treeLarge" : "treeSmall", x: px, y: py, rot: rand() * Math.PI * 2, scale: 0.3 + rand() * 0.22 });
    }
  }

  // Tyre stacks around the outside of the sharpest corners.
  const turns = turnAmounts(track);
  for (let i = 0; i < track.n; i += 4) {
    if (Math.abs(turns[i]) < 0.55) continue;
    const [dx, dy] = track.dirAt(i);
    const out = turns[i] > 0 ? [dy, -dx] : [-dy, dx]; // outside of the turn
    const p = track.points[i];
    const d = HALF_WIDTH + 62;
    const x = p[0] + out[0] * d, y = p[1] + out[1] * d;
    if (!clearOf(x, y, 50)) continue;
    items.push({ kind: "tires", x, y, rot: rand() * Math.PI, scale: 0.5 });
  }

  // A few cones and barrels near the start line.
  const [sx, sy] = track.dirAt(0);
  const s = track.points[0];
  for (const side of [-1, 1]) {
    for (let k = 0; k < 3; k++) {
      const along = -40 + k * 40;
      const off = side * (HALF_WIDTH + 30);
      items.push({ kind: k === 1 ? "barrel" : "cone", x: s[0] + sx * along - sy * off, y: s[1] + sy * along + sx * off, rot: 0, scale: 0.5 });
    }
  }
  return items;
}
