// A track: a closed loop of control points (from a JSON file in tracks/), smoothed with
// Catmull-Rom into a centerline. Lap counting, "am I on the road?", item boxes and drawing all
// work from that centerline. Index 0 of the centerline is the start/finish line.
import { HALF_WIDTH } from "./constants.js";

function catmull(points, samplesPerSeg) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

// Builds a track from its data:
//   control    [[x, y], …] the loop, in driving order (the first point is the start line)
//   roadWidth  world units (default 2 × HALF_WIDTH)
//   bridge     [from, to] as fractions of a lap: that stretch is a bridge over the rest
//   itemRows   fractions of a lap where a row of item boxes sits
//   id, name, blurb, theme  shown to players and used for drawing
export function buildTrack(def, samplesPerSeg = 30) {
  const data = Array.isArray(def) ? { control: def } : def;
  const control = data.control;
  const points = catmull(control, samplesPerSeg);
  const n = points.length;
  const halfWidth = (data.roadWidth ?? HALF_WIDTH * 2) / 2;
  const wrap = (i) => ((i % n) + n) % n;

  // Direction of the track at index i (unit vector).
  function dirAt(i) {
    const a = points[wrap(i - 1)], b = points[wrap(i + 1)];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  }

  // Nearest centerline index, searching around a previous guess (fast) or everywhere (guess < 0).
  // Searching near the guess also keeps a car on its own stretch where the track crosses itself.
  function nearestIndex(x, y, guess = -1) {
    let best = 0, bestD = Infinity;
    const scan = (i) => {
      const k = wrap(i);
      const p = points[k];
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d < bestD) { bestD = d; best = k; }
    };
    if (guess < 0) for (let i = 0; i < n; i++) scan(i);
    else for (let k = -40; k <= 40; k++) scan(guess + k);
    return { idx: best, dist: Math.sqrt(bestD) };
  }

  // Bridge: cars on this stretch are on layer 1 (up on the bridge), everyone else on layer 0.
  const bridge = data.bridge ? { from: Math.round(data.bridge[0] * n), to: Math.round(data.bridge[1] * n) } : null;
  const layerAt = (idx) => (bridge && idx >= bridge.from && idx <= bridge.to ? 1 : 0);

  // Item boxes: rows of three across the road.
  const itemSpots = [];
  for (const f of data.itemRows ?? []) {
    const idx = wrap(Math.round(f * n));
    const [dx, dy] = dirAt(idx);
    for (const side of [-1, 0, 1]) {
      const off = side * halfWidth * 0.5;
      itemSpots.push({ idx, x: points[idx][0] - dy * off, y: points[idx][1] + dx * off });
    }
  }

  // Length of one lap along the centerline, in world units.
  let length = 0;
  for (let i = 0; i < n; i++) length += Math.hypot(points[(i + 1) % n][0] - points[i][0], points[(i + 1) % n][1] - points[i][1]);

  return {
    id: data.id ?? "custom",
    name: data.name ?? "Custom track",
    blurb: data.blurb ?? "",
    theme: data.theme ?? {},
    control, points, n, length, halfWidth, bridge, itemSpots,
    dirAt, nearestIndex, layerAt,
  };
}
