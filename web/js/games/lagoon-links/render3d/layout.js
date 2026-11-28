// Where everything is on the island: the nine holes laid out three by three (played in a snake
// from the front left, so the camera always flies to a neighbour), the shape of the island and its
// beach, the height of the ground, and which spots are free for palms and flowers.
// The 3D world is in metres, and one tile of a hole is one metre, so a hole's own coordinates
// (centred on its middle, north = -z) only need its offset added.
import { HOLES } from "../holes.js";
import { holeAt } from "../sim/game.js";
import { groundAt } from "../sim/course.js";

const COL_GAP = 22; // metres between the middles of neighbouring holes, west to east
const ROW_GAP = 17; // and north to south
export const GROUND_Y = -0.12; // the lawn round the courses (just under the felt's skirts)
export const POOL_Y = -0.07; // the water in a hole's pools
export const SEA_Y = -0.6; // the lagoon
export const ISLAND = { a: 41, b: 32 }; // half the island's size (to the edge of the grass)
export const VOLCANO = { x: 6, z: -55, r: 24, h: 15 };

// The middle of hole n (0-based) on the island.
export function holeOffset(n) {
  const row = Math.floor(n / 3), k = n % 3;
  const col = row % 2 ? 2 - k : k;
  return { x: (col - 1) * COL_GAP, z: (1 - row) * ROW_GAP };
}

export const HOLE_COUNT = HOLES.length;
export const holes = () => HOLES.map((_, n) => holeAt(n));

// How far (x, z) is outside the grass edge (negative: inland). A rounded square with a gently
// wobbling coast, so it doesn't look drawn with a compass.
export function shoreDistance(x, z) {
  const a = Math.atan2(z, x);
  const wob = 1 + 0.035 * Math.sin(a * 3 + 0.7) + 0.025 * Math.sin(a * 7 + 2.1) + 0.012 * Math.sin(a * 13 + 0.3);
  const u = Math.abs(x) / (ISLAND.a * wob), v = Math.abs(z) / (ISLAND.b * wob);
  return ((u ** 4 + v ** 4) ** 0.25 - 1) * ISLAND.b * wob;
}

// How far (x, z) is from the nearest hole's rectangle (0 inside one).
export function courseDistance(x, z) {
  let best = Infinity;
  for (let n = 0; n < HOLE_COUNT; n++) {
    const o = holeOffset(n), h = holeAt(n);
    const dx = Math.max(0, Math.abs(x - o.x) - h.W / 2), dz = Math.max(0, Math.abs(z - o.z) - h.H / 2);
    best = Math.min(best, Math.hypot(dx, dz));
  }
  return best;
}

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// The ground's height: flat lawn round the courses, low grassy mounds between them, the beach
// sloping into the lagoon, and the volcano rising out of the sea at the back.
export function terrainHeight(x, z) {
  const d = shoreDistance(x, z);
  let y;
  if (d < 0) {
    const free = smooth(1.2, 5, courseDistance(x, z)) * smooth(0, -5, d);
    const mound = Math.max(0, Math.sin(x * 0.23 + 1.3) * Math.sin(z * 0.29 + 0.4) + 0.45 * Math.sin(x * 0.61 + z * 0.47) - 0.2);
    y = GROUND_Y + free * mound * 0.7;
  } else if (d < 6) y = GROUND_Y + (SEA_Y - 0.08 - GROUND_Y) * (d / 6) ** 1.2; // the beach, into the water at about 5 m
  else y = SEA_Y - 0.08 - Math.min(4, (d - 6) * 0.14);
  const vr = Math.hypot(x - VOLCANO.x, (z - VOLCANO.z) * 1.15) / VOLCANO.r;
  if (vr < 1) {
    // A cone with a bowl-shaped crater at the top.
    const cone = (1 - Math.max(vr, 0.17)) ** 1.35 * VOLCANO.h;
    const crater = vr < 0.17 ? (1 - (vr / 0.17) ** 2) * 2.5 : 0;
    y = Math.max(y, SEA_Y - 2 + cone - crater);
  }
  return y;
}

// What's at (x, z) on the island for the scenery: "course" (on or right next to a hole's felt,
// water or borders), "sand" (the beach), "grass", or "sea".
export function groundKind(x, z, margin = 0.45) {
  const d = shoreDistance(x, z);
  if (d > 4.5) return "sea";
  if (d > -1.2) return "sand";
  for (let n = 0; n < HOLE_COUNT; n++) {
    const o = holeOffset(n), h = holeAt(n);
    const lx = x - o.x, lz = z - o.z;
    if (Math.abs(lx) > h.W / 2 + margin || Math.abs(lz) > h.H / 2 + margin) continue;
    for (const [dx, dz] of [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin], [margin, margin], [-margin, margin], [margin, -margin], [-margin, -margin]]) {
      if (groundAt(h, lx + dx, lz + dz).kind !== "void") return "course";
    }
  }
  return "grass";
}

// The world point for a spot on hole n.
export function toWorld(n, x, y, z, out = { x: 0, y: 0, z: 0 }) {
  const o = holeOffset(n);
  out.x = x + o.x;
  out.y = y;
  out.z = z + o.z;
  return out;
}
