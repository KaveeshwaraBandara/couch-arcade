// Turns a hole's plan (holes.js: rows of tile letters) into what the ball rolls on: the height of
// the felt everywhere, the wooden borders it bounces off, the water, the cup and the tee, plus a
// map of how far every spot is from the cup (for the computer players and the aim hint).
// No DOM: the host, remote screens, phones and the tests all build holes with this.
//
// Tiles are one unit square. Column 0 is the west (left) edge and row 0 the north (far) edge, so
// on the big screen, which looks north, the plan reads the way it's drawn. The hole is centred on
// x = 0, z = 0; north is -z.
//
//   .  felt          T  the tee (felt)        H  the cup (felt, must be flat)
//   :  sand (slow)   =  a wooden bridge       ~  water (a penalty stroke)
//   #  nothing: a border goes round it
//   ^ v < >  a ramp rising one level towards north, south, west or east
//   n  a hill (a bump in the middle of the tile)
//   ◣ ◢ ◤ ◥  half tiles: felt in that corner, a border along the diagonal
//
// `levels` (optional, same shape) gives each tile's level as a digit; a ramp's level is its low
// side. Where two tiles meet at different heights there's a border, so plateaus have walls round
// them and ramps are the way up.
import { LEVEL_H, HILL_H, WALL_H, CUP_RADIUS, BALL_RADIUS } from "../constants.js";

export const WALL_T = 0.08; // a border's thickness (the ball bounces off its face)
const FLOW_RES = 4; // cells per tile in the distance-to-cup map
const SHAPES = { "◣": "sw", "◢": "se", "◤": "nw", "◥": "ne" };
const RAMPS = { "^": "n", v: "s", "<": "w", ">": "e" };
const SURFACES = { ":": "sand", "=": "wood" };
// Which sides of a tile have felt along them, by shape.
const SIDES = { full: ["n", "e", "s", "w"], sw: ["s", "w"], se: ["s", "e"], nw: ["n", "w"], ne: ["n", "e"] };
const STEP = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const OPPOSITE = { n: "s", s: "n", w: "e", e: "w" };

export function buildHole(def) {
  const rows = def.map;
  const H = rows.length;
  const W = Math.max(...rows.map((r) => [...r].length));
  const levels = def.levels ?? null;
  const tiles = [];
  let tee = null, cup = null;
  for (let r = 0; r < H; r++) {
    const chars = [...rows[r]];
    const lv = levels ? [...levels[r]] : [];
    for (let c = 0; c < W; c++) {
      const ch = chars[c] ?? "#";
      const level = Number(lv[c]) || 0;
      const x0 = c - W / 2, z0 = r - H / 2;
      const t = { c, r, x0, z0, ch, level, kind: "void", surface: "felt", shape: "full", ramp: null, hill: false };
      if (ch === "~") t.kind = "water";
      else if (ch !== "#" && ch !== " ") {
        t.kind = "floor";
        t.shape = SHAPES[ch] ?? "full";
        t.ramp = RAMPS[ch] ?? null;
        t.hill = ch === "n";
        t.surface = SURFACES[ch] ?? "felt";
        if (ch === "T") tee = { x: x0 + 0.5, z: z0 + 0.5 };
        if (ch === "H") cup = { x: x0 + 0.5, z: z0 + 0.5 };
      }
      t.corners = cornerHeights(t);
      tiles.push(t);
    }
  }
  if (!tee || !cup) throw new Error(`Hole "${def.name}" needs a T and an H`);
  const hole = {
    name: def.name, par: def.par, W, H, tiles, tee, cup,
    cupY: 0, walls: [], parts: [], grid: null, flow: null, bounds: null,
  };
  hole.cupY = heightAt(hole, cup.x, cup.z);
  hole.walls = buildWalls(hole);
  hole.parts = (def.parts ?? []).map((p, i) => placePart(hole, p, i));
  hole.grid = wallGrid(hole);
  hole.bounds = { minX: -W / 2, maxX: W / 2, minZ: -H / 2, maxZ: H / 2 };
  hole.flow = flowField(hole);
  return hole;
}

// ---------- Tiles and heights ----------

export function tileAt(hole, x, z) {
  const c = Math.floor(x + hole.W / 2), r = Math.floor(z + hole.H / 2);
  if (c < 0 || r < 0 || c >= hole.W || r >= hole.H) return null;
  return hole.tiles[r * hole.W + c];
}

function cornerHeights(t) {
  const lo = t.level * LEVEL_H, hi = (t.level + 1) * LEVEL_H;
  const h = { nw: lo, ne: lo, sw: lo, se: lo };
  if (t.ramp === "n") { h.nw = hi; h.ne = hi; }
  if (t.ramp === "s") { h.sw = hi; h.se = hi; }
  if (t.ramp === "w") { h.nw = hi; h.sw = hi; }
  if (t.ramp === "e") { h.ne = hi; h.se = hi; }
  return h;
}

// Is (u, v) (0..1 across the tile, west→east and north→south) on this tile's felt?
function onShape(shape, u, v) {
  if (shape === "sw") return v >= u;
  if (shape === "se") return u + v >= 1;
  if (shape === "nw") return u + v <= 1;
  if (shape === "ne") return u >= v;
  return true;
}

// What's under (x, z): "floor" (with its tile), "water" or "void".
export function groundAt(hole, x, z) {
  const t = tileAt(hole, x, z);
  if (!t) return { kind: "void", tile: null };
  if (t.kind === "floor" && !onShape(t.shape, x - t.x0, z - t.z0)) return { kind: "void", tile: t };
  return { kind: t.kind, tile: t };
}

// The felt's height at (x, z), and its slope (dh/dx, dh/dz), written into `out`.
export function surface(hole, x, z, out = { h: 0, gx: 0, gz: 0 }) {
  const t = tileAt(hole, x, z);
  if (!t || t.kind !== "floor") { out.h = t ? t.level * LEVEL_H : 0; out.gx = out.gz = 0; return out; }
  const u = Math.min(1, Math.max(0, x - t.x0)), v = Math.min(1, Math.max(0, z - t.z0));
  const k = t.corners;
  const north = k.nw + (k.ne - k.nw) * u, south = k.sw + (k.se - k.sw) * u;
  out.h = north + (south - north) * v;
  out.gx = (k.ne - k.nw) * (1 - v) + (k.se - k.sw) * v;
  out.gz = south - north;
  if (t.hill) {
    // sin² × sin²: flat and level at the tile's edges, so a hill joins the felt round it smoothly.
    const su = Math.sin(Math.PI * u), sv = Math.sin(Math.PI * v);
    out.h += HILL_H * su * su * sv * sv;
    out.gx += HILL_H * Math.PI * Math.sin(2 * Math.PI * u) * sv * sv;
    out.gz += HILL_H * Math.PI * Math.sin(2 * Math.PI * v) * su * su;
  }
  return out;
}

export const heightAt = (hole, x, z) => surface(hole, x, z).h;

// ---------- Borders ----------

// Every border as a segment a→b (on the ground plane) with its height at each end:
// { ax, az, bx, bz, baseA, baseB, topA, topB, outer } (outer: round the edge of the course).
function buildWalls(hole) {
  const out = [];
  const seen = new Set();
  const edgeKey = (ax, az, bx, bz) => {
    const k1 = `${ax},${az}`, k2 = `${bx},${bz}`;
    return k1 < k2 ? `${k1}|${k2}` : `${k2}|${k1}`;
  };
  for (const t of hole.tiles) {
    if (t.kind !== "floor") continue;
    for (const side of SIDES[t.shape]) {
      const [a, b] = edgeCorners(side);
      const [dc, dr] = STEP[side];
      const n = neighbour(hole, t.c + dc, t.r + dr);
      const hA = t.corners[a], hB = t.corners[b];
      const [ax, az] = cornerXZ(t, a), [bx, bz] = cornerXZ(t, b);
      let wall = null;
      if (!n || n.kind === "void") wall = { baseA: -1, baseB: -1, topA: hA + WALL_H, topB: hB + WALL_H, outer: true };
      else if (n.kind === "floor") {
        const meets = SIDES[n.shape].includes(OPPOSITE[side]);
        const nA = n.corners[mirror(a, side)], nB = n.corners[mirror(b, side)];
        if (!meets) wall = { baseA: hA, baseB: hB, topA: hA + WALL_H, topB: hB + WALL_H, outer: false };
        else if (Math.abs(nA - hA) > 1e-6 || Math.abs(nB - hB) > 1e-6) {
          wall = { baseA: Math.min(hA, nA), baseB: Math.min(hB, nB), topA: Math.max(hA, nA) + WALL_H, topB: Math.max(hB, nB) + WALL_H, outer: false };
        }
      }
      if (!wall) continue; // open felt, or the edge of the water
      const key = edgeKey(ax, az, bx, bz);
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ax, az, bx, bz, ...wall });
    }
    if (t.shape !== "full") {
      // The diagonal of a half tile.
      const [a, b] = t.shape === "sw" || t.shape === "ne" ? ["nw", "se"] : ["ne", "sw"];
      const [ax, az] = cornerXZ(t, a), [bx, bz] = cornerXZ(t, b);
      out.push({ ax, az, bx, bz, baseA: -1, baseB: -1, topA: t.corners[a] + WALL_H, topB: t.corners[b] + WALL_H, outer: true });
    }
  }
  return mergeWalls(out);
}

function neighbour(hole, c, r) {
  if (c < 0 || r < 0 || c >= hole.W || r >= hole.H) return null;
  return hole.tiles[r * hole.W + c];
}
// The two corners along a side, going clockwise.
function edgeCorners(side) {
  return { n: ["nw", "ne"], e: ["ne", "se"], s: ["se", "sw"], w: ["sw", "nw"] }[side];
}
// The neighbour's name for the same corner, across `side`.
function mirror(corner, side) {
  const flipNS = { nw: "sw", ne: "se", sw: "nw", se: "ne" }, flipWE = { nw: "ne", ne: "nw", sw: "se", se: "sw" };
  return side === "n" || side === "s" ? flipNS[corner] : flipWE[corner];
}
function cornerXZ(t, corner) {
  return [t.x0 + (corner[1] === "e" ? 1 : 0), t.z0 + (corner[0] === "s" ? 1 : 0)];
}

// Joins borders that continue each other in a straight line at the same heights, so the model
// has long beams instead of a box per tile (and the ball has fewer to check).
function mergeWalls(walls) {
  const flat = (w) => w.baseA === w.baseB && w.topA === w.topB;
  let merged = true;
  while (merged) {
    merged = false;
    for (let i = 0; i < walls.length && !merged; i++) {
      const a = walls[i];
      if (!flat(a)) continue;
      for (let j = i + 1; j < walls.length; j++) {
        const b = walls[j];
        if (!flat(b) || a.baseA !== b.baseA || a.topA !== b.topA || a.outer !== b.outer) continue;
        const joined = joinCollinear(a, b);
        if (joined) { walls[i] = { ...a, ...joined }; walls.splice(j, 1); merged = true; break; }
      }
    }
  }
  return walls;
}
function joinCollinear(a, b) {
  const dx = a.bx - a.ax, dz = a.bz - a.az;
  const cross = (px, pz) => dx * (pz - a.az) - dz * (px - a.ax);
  if (Math.abs(cross(b.ax, b.az)) > 1e-9 || Math.abs(cross(b.bx, b.bz)) > 1e-9) return null;
  const pts = [[a.ax, a.az], [a.bx, a.bz], [b.ax, b.az], [b.bx, b.bz]];
  const same = (p, q) => Math.abs(p[0] - q[0]) < 1e-9 && Math.abs(p[1] - q[1]) < 1e-9;
  // They must share an end, and that end must be in the middle of the joined beam.
  const shared = pts.slice(0, 2).find((p) => pts.slice(2).some((q) => same(p, q)));
  if (!shared) return null;
  const ends = pts.filter((p) => !same(p, shared));
  if (ends.length !== 2) return null;
  const along = (p) => (p[0] - shared[0]) * dx + (p[1] - shared[1]) * dz;
  if (Math.sign(along(ends[0])) === Math.sign(along(ends[1]))) return null;
  return { ax: ends[0][0], az: ends[0][1], bx: ends[1][0], bz: ends[1][1] };
}

// Borders sorted into the tiles they pass near, so the ball only checks the few close by.
function wallGrid(hole) {
  const cells = Array.from({ length: hole.W * hole.H }, () => []);
  const pad = BALL_RADIUS + WALL_T;
  hole.walls.forEach((w, i) => {
    const minC = Math.floor(Math.min(w.ax, w.bx) - pad + hole.W / 2), maxC = Math.floor(Math.max(w.ax, w.bx) + pad + hole.W / 2);
    const minR = Math.floor(Math.min(w.az, w.bz) - pad + hole.H / 2), maxR = Math.floor(Math.max(w.az, w.bz) + pad + hole.H / 2);
    for (let r = Math.max(0, minR); r <= Math.min(hole.H - 1, maxR); r++) {
      for (let c = Math.max(0, minC); c <= Math.min(hole.W - 1, maxC); c++) {
        const x0 = c - hole.W / 2, z0 = r - hole.H / 2;
        if (segBoxDistance(w, x0, z0) <= pad) cells[r * hole.W + c].push(i);
      }
    }
  });
  return cells;
}
// Roughly how close a segment comes to a tile (0 if it crosses it).
function segBoxDistance(w, x0, z0) {
  let best = Infinity;
  for (let i = 0; i <= 16; i++) {
    const s = i / 16, x = w.ax + (w.bx - w.ax) * s, z = w.az + (w.bz - w.az) * s;
    const dx = Math.max(x0 - x, 0, x - (x0 + 1)), dz = Math.max(z0 - z, 0, z - (z0 + 1));
    best = Math.min(best, Math.hypot(dx, dz));
  }
  return best;
}

export function wallsNear(hole, x, z) {
  const t = tileAt(hole, x, z);
  return t ? hole.grid[t.r * hole.W + t.c] : [];
}

// Does the straight line from (x1, z1) to (x2, z2) cross a border?
export function crossesWall(hole, x1, z1, x2, z2, margin = 0) {
  for (const w of hole.walls) {
    if (segmentsMeet(x1, z1, x2, z2, w.ax, w.az, w.bx, w.bz, margin)) return true;
  }
  return false;
}
function segmentsMeet(ax, az, bx, bz, cx, cz, dx, dz, margin) {
  const d1 = orient(cx, cz, dx, dz, ax, az), d2 = orient(cx, cz, dx, dz, bx, bz);
  const d3 = orient(ax, az, bx, bz, cx, cz), d4 = orient(ax, az, bx, bz, dx, dz);
  if (d1 * d2 < 0 && d3 * d4 < 0) return true;
  if (!margin) return false;
  return segDist(ax, az, bx, bz, cx, cz, dx, dz) < margin;
}
const orient = (ax, az, bx, bz, cx, cz) => (bx - ax) * (cz - az) - (bz - az) * (cx - ax);
function pointSeg(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const s = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return Math.hypot(px - (ax + dx * s), pz - (az + dz * s));
}
function segDist(ax, az, bx, bz, cx, cz, dx, dz) {
  return Math.min(pointSeg(ax, az, cx, cz, dx, dz), pointSeg(bx, bz, cx, cz, dx, dz), pointSeg(cx, cz, ax, az, bx, bz), pointSeg(dx, dz, ax, az, bx, bz));
}

// ---------- Obstacles ----------

// A part's spot, from tile coordinates [column, row] (the middle of that tile; halves are fine).
function placePart(hole, p, i) {
  const at = (cr) => ({ x: cr[0] - hole.W / 2 + 0.5, z: cr[1] - hole.H / 2 + 0.5 });
  const part = { ...p, id: i };
  if (p.at) Object.assign(part, at(p.at));
  if (p.from) part.a = at(p.from);
  if (p.to) part.b = at(p.to);
  part.y = heightAt(hole, part.x ?? part.a.x, part.z ?? part.a.z);
  return part;
}

// ---------- How far from the cup ----------

// Distances to the cup over a grid of FLOW_RES cells per tile, going round borders (not through
// them), never through water, and through pipes. Computer players use it to judge where a putt
// leaves them, and the aim hint follows it downhill.
function flowField(hole) {
  const cw = hole.W * FLOW_RES, ch = hole.H * FLOW_RES;
  const dist = new Float64Array(cw * ch).fill(Infinity); // (64-bit: the heap compares against these exactly)
  const open = new Uint8Array(cw * ch);
  const cx = (i) => (i % cw + 0.5) / FLOW_RES - hole.W / 2;
  const cz = (i) => (Math.floor(i / cw) + 0.5) / FLOW_RES - hole.H / 2;
  for (let i = 0; i < open.length; i++) {
    const g = groundAt(hole, cx(i), cz(i));
    open[i] = g.kind === "floor" && clearOfWalls(hole, cx(i), cz(i)) ? 1 : 0;
  }
  const cellOf = (x, z) => Math.floor((z + hole.H / 2) * FLOW_RES) * cw + Math.floor((x + hole.W / 2) * FLOW_RES);
  const pipes = hole.parts.filter((p) => p.type === "pipe");
  // Dijkstra with a simple binary heap.
  const heap = new MinHeap();
  const start = cellOf(hole.cup.x, hole.cup.z);
  dist[start] = 0;
  heap.push(start, 0);
  const NB = [[1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1], [1, 1, Math.SQRT2], [1, -1, Math.SQRT2], [-1, 1, Math.SQRT2], [-1, -1, Math.SQRT2]];
  while (heap.size) {
    const [i, d] = heap.pop();
    if (d > dist[i]) continue;
    const x = i % cw, z = Math.floor(i / cw);
    for (const [dx, dz, len] of NB) {
      const nx = x + dx, nz = z + dz;
      if (nx < 0 || nz < 0 || nx >= cw || nz >= ch) continue;
      const j = nz * cw + nx;
      if (!open[j]) continue;
      const nd = d + len / FLOW_RES;
      if (nd >= dist[j]) continue;
      if (crossesWallNear(hole, cx(i), cz(i), cx(j), cz(j))) continue;
      dist[j] = nd;
      heap.push(j, nd);
    }
    // A pipe's exit leads back to its mouth (distance flows backwards from the cup).
    for (const p of pipes) {
      if (cellOf(p.b.x, p.b.z) !== i) continue;
      const j = cellOf(p.a.x, p.a.z);
      if (d + 0.5 < dist[j]) { dist[j] = d + 0.5; heap.push(j, d + 0.5); }
    }
  }
  return { res: FLOW_RES, cw, ch, dist, open };
}
function clearOfWalls(hole, x, z) {
  for (const i of wallsNear(hole, x, z)) {
    const w = hole.walls[i];
    if (pointSeg(x, z, w.ax, w.az, w.bx, w.bz) < WALL_T / 2 + 0.02) return false;
  }
  return true;
}
function crossesWallNear(hole, x1, z1, x2, z2) {
  for (const i of wallsNear(hole, x1, z1)) {
    const w = hole.walls[i];
    if (segmentsMeet(x1, z1, x2, z2, w.ax, w.az, w.bx, w.bz, WALL_T / 2)) return true;
  }
  return false;
}

// Distance to the cup from (x, z) along the felt (Infinity if it can't get there).
export function distanceToCup(hole, x, z) {
  const f = hole.flow;
  const gx = (x + hole.W / 2) * f.res - 0.5, gz = (z + hole.H / 2) * f.res - 0.5;
  // The nearest open cell, plus the straight bit to its middle.
  let best = Infinity;
  const ix = Math.round(gx), iz = Math.round(gz);
  for (let dz = -1; dz <= 1; dz++) {
    for (let dx = -1; dx <= 1; dx++) {
      const cx = ix + dx, cz = iz + dz;
      if (cx < 0 || cz < 0 || cx >= f.cw || cz >= f.ch) continue;
      const d = f.dist[cz * f.cw + cx];
      if (d === Infinity) continue;
      best = Math.min(best, d + Math.hypot(cx - gx, cz - gz) / f.res);
    }
  }
  return best;
}

// Which way to aim from (x, z) to head round the hole: straight at the cup when nothing's in the
// way, else at the furthest point of the way round that can be seen from here. Radians, 0 = north,
// clockwise (east is +π/2).
export function aimHint(hole, x, z) {
  const path = pathToCup(hole, x, z);
  let target = path.at(-1) ?? hole.cup;
  for (let k = path.length - 1; k >= 0; k--) {
    if (clearLine(hole, x, z, path[k].x, path[k].z)) { target = path[k]; break; }
  }
  return Math.atan2(target.x - x, -(target.z - z));
}
function pathToCup(hole, x, z) {
  const f = hole.flow;
  let ix = Math.floor((x + hole.W / 2) * f.res), iz = Math.floor((z + hole.H / 2) * f.res);
  const pts = [];
  for (let n = 0; n < f.cw * f.ch; n++) {
    let best = -1, bestD = f.dist[iz * f.cw + ix] ?? Infinity;
    for (let dz = -1; dz <= 1; dz++) {
      for (let dx = -1; dx <= 1; dx++) {
        const cx = ix + dx, cz = iz + dz;
        if (cx < 0 || cz < 0 || cx >= f.cw || cz >= f.ch) continue;
        const d = f.dist[cz * f.cw + cx];
        if (d < bestD - 1e-6) { bestD = d; best = cz * f.cw + cx; }
      }
    }
    if (best < 0) break;
    ix = best % f.cw;
    iz = Math.floor(best / f.cw);
    pts.push({ x: (ix + 0.5) / f.res - hole.W / 2, z: (iz + 0.5) / f.res - hole.H / 2 });
    if (bestD === 0) break;
  }
  pts.push(hole.cup);
  return pts;
}
// A clear putting line: no border in the way (with room for the ball) and felt all along it.
export function clearLine(hole, x1, z1, x2, z2) {
  const len = Math.hypot(x2 - x1, z2 - z1);
  const n = Math.max(2, Math.ceil(len * 6));
  for (let i = 1; i <= n; i++) {
    const s = i / n;
    if (groundAt(hole, x1 + (x2 - x1) * s, z1 + (z2 - z1) * s).kind !== "floor") return false;
  }
  for (const w of hole.walls) {
    if (segmentsMeet(x1, z1, x2, z2, w.ax, w.az, w.bx, w.bz, BALL_RADIUS + WALL_T / 2)) return false;
  }
  return true;
}

class MinHeap {
  constructor() { this.items = []; }
  get size() { return this.items.length; }
  push(i, d) {
    const a = this.items;
    a.push([i, d]);
    let k = a.length - 1;
    while (k > 0) {
      const p = (k - 1) >> 1;
      if (a[p][1] <= a[k][1]) break;
      [a[p], a[k]] = [a[k], a[p]];
      k = p;
    }
  }
  pop() {
    const a = this.items;
    const top = a[0];
    const last = a.pop();
    if (a.length) {
      a[0] = last;
      let k = 0;
      for (;;) {
        const l = 2 * k + 1, r = l + 1;
        let m = k;
        if (l < a.length && a[l][1] < a[m][1]) m = l;
        if (r < a.length && a[r][1] < a[m][1]) m = r;
        if (m === k) break;
        [a[m], a[k]] = [a[k], a[m]];
        k = m;
      }
    }
    return top;
  }
}

export { CUP_RADIUS };
