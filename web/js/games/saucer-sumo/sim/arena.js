// The arena: a hexagon of hexagonal tiles, ring after ring round the middle tile. Partway into a
// round the outer ring starts to crumble (each tile shakes and glows red, then drops), then the
// next ring in, until only the middle is left. No DOM: runs in Node for the tests.
//
// Tiles use axial hex coordinates (q, r), "pointy top": x = TILE·√3·(q + r/2), z = TILE·1.5·r.
import { TILE, RINGS, SAFE_RING, COLLAPSE_START, COLLAPSE_EVERY, COLLAPSE_SPREAD, WARN_TIME } from "../constants.js";

const SQRT3 = Math.sqrt(3);

export const hexDistance = (q, r) => (Math.abs(q) + Math.abs(r) + Math.abs(q + r)) / 2;
export const tileCenter = (q, r) => [TILE * SQRT3 * (q + r / 2), TILE * 1.5 * r];

// The tile under a point (rounded to the nearest hex), as [q, r].
export function tileAt(x, z) {
  const fq = ((SQRT3 / 3) * x - z / 3) / TILE;
  const fr = ((2 / 3) * z) / TILE;
  const fs = -fq - fr;
  let q = Math.round(fq), r = Math.round(fr), s = Math.round(fs);
  const dq = Math.abs(q - fq), dr = Math.abs(r - fr), ds = Math.abs(s - fs);
  if (dq > dr && dq > ds) q = -r - s;
  else if (dr > ds) r = -q - s;
  return [q + 0, r + 0]; // (+ 0 turns -0 into 0)
}

// Every tile, in a fixed order (ring by ring, going round): { i, q, r, ring, x, z }.
export const TILES = (() => {
  const out = [];
  for (let ring = 0; ring < RINGS; ring++) {
    if (ring === 0) { out.push({ q: 0, r: 0, ring }); continue; }
    // Walk round the ring: start at one corner, then six sides of `ring` steps.
    const dirs = [[1, 0], [1, -1], [0, -1], [-1, 0], [-1, 1], [0, 1]];
    let q = -ring, r = ring; // the corner at dirs[4] * ring
    for (const [dq, dr] of dirs) {
      for (let k = 0; k < ring; k++) {
        out.push({ q, r, ring });
        q += dq;
        r += dr;
      }
    }
  }
  return out.map((t, i) => {
    const [x, z] = tileCenter(t.q, t.r);
    return { ...t, i, x, z };
  });
})();

const INDEX = new Map(TILES.map((t) => [`${t.q},${t.r}`, t.i]));
export const tileIndex = (q, r) => INDEX.get(`${q},${r}`) ?? -1;

// When each tile drops (seconds into the round), or Infinity for the safe middle. A ring crumbles
// round from a random starting tile, a little out of order, so it reads as cracking rather than a
// machine switching tiles off. `rand` is the round's seeded random.
export function collapsePlan(rand) {
  const at = new Array(TILES.length).fill(Infinity);
  for (let ring = RINGS - 1, n = 0; ring > SAFE_RING; ring--, n++) {
    const tiles = TILES.filter((t) => t.ring === ring);
    const start = Math.floor(rand() * tiles.length);
    const dir = rand() < 0.5 ? 1 : -1;
    tiles.forEach((_, k) => {
      const t = tiles[(start + dir * k + tiles.length * 2) % tiles.length];
      const along = k / tiles.length;
      at[t.i] = COLLAPSE_START + n * COLLAPSE_EVERY + WARN_TIME + along * COLLAPSE_SPREAD + (rand() - 0.5) * 0.35;
    });
  }
  return at;
}

// Tile states at a moment: 0 solid, 1 warning (shaking, red), 2 gone.
export function tileStates(plan, time, out = new Uint8Array(TILES.length)) {
  for (let i = 0; i < plan.length; i++) out[i] = time >= plan[i] ? 2 : time >= plan[i] - WARN_TIME ? 1 : 0;
  return out;
}

// The state of the floor at a point: 0 solid, 1 about to drop, 2 nothing there.
export function stateAt(states, x, z) {
  const [q, r] = tileAt(x, z);
  if (hexDistance(q, r) >= RINGS) return 2;
  const i = tileIndex(q, r);
  return i >= 0 ? states[i] : 2;
}

// Is there floor under this point? (Warning tiles still hold you up.)
export const solidAt = (states, x, z) => stateAt(states, x, z) !== 2;

// How far it is to the middle of the nearest tile still standing (for bots running from the edge).
export function nearestSafe(states, x, z) {
  let best = null, bestD = Infinity;
  for (const t of TILES) {
    if (states[t.i] !== 0) continue;
    const d = Math.hypot(t.x - x, t.z - z);
    if (d < bestD) { bestD = d; best = t; }
  }
  return best;
}

// The arena's radius right now: the furthest solid tile's middle from the centre, plus a tile.
export function arenaRadius(states) {
  let r = 0;
  for (const t of TILES) if (states[t.i] === 0) r = Math.max(r, Math.hypot(t.x, t.z));
  return r + TILE * 0.9;
}
