// The track: a closed loop of control points, smoothed with Catmull-Rom into a centerline.
// Everything else (lap counting, "am I on the road?", drawing) works from that centerline.

// The original Tilt Racers loop.
export const CLASSIC_CONTROL = [
  [260, 450], [300, 220], [560, 130], [800, 260], [1040, 140], [1330, 190],
  [1420, 420], [1300, 640], [1020, 600], [860, 760], [560, 780], [330, 680],
];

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

// Builds a track object from control points. `points` is the smoothed centerline (index 0 = start line).
export function buildTrack(control, samplesPerSeg = 30) {
  const points = catmull(control, samplesPerSeg);
  const n = points.length;

  // Direction of the track at index i (unit vector).
  function dirAt(i) {
    const a = points[(((i - 1) % n) + n) % n], b = points[(i + 1) % n];
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    return [dx / l, dy / l];
  }

  // Nearest centerline index, searching around a previous guess (fast) or everywhere (guess < 0).
  function nearestIndex(x, y, guess = -1) {
    let best = 0, bestD = Infinity;
    const scan = (i) => {
      const k = ((i % n) + n) % n;
      const p = points[k];
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d < bestD) { bestD = d; best = k; }
    };
    if (guess < 0) for (let i = 0; i < n; i++) scan(i);
    else for (let k = -40; k <= 40; k++) scan(guess + k);
    return { idx: best, dist: Math.sqrt(bestD) };
  }

  return { control, points, n, dirAt, nearestIndex };
}

export const DEFAULT_TRACK = buildTrack(CLASSIC_CONTROL);
