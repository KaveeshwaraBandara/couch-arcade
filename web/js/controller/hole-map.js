// The map of the hole on the golf controller: the whole hole from above, the way the big screen
// looks up it (north at the top), with your ball and your aim. Point or drag anywhere on it to aim
// at that spot. The aim line runs to the first border and shows the bounce off it, so you can
// line up a bank shot.
//
//   const map = createHoleMap(canvas, { onAim, onTick })
//   map.setHole(n)            which of the course's holes (0-based)
//   map.setBall(x, z, color)  your ball, in the hole's tiles
//   map.setAim(angle)         radians, 0 = north (up), clockwise
//   map.setEnabled(on)        only while it's your putt
import { HOLES } from "../games/lagoon-links/holes.js";
import { buildHole, WALL_T } from "../games/lagoon-links/sim/course.js";
import { spinnerAt, pipeExit } from "../games/lagoon-links/sim/parts.js";
import { BALL_RADIUS, CUP_RADIUS, PIPE_RADIUS } from "../games/lagoon-links/constants.js";

const COLORS = { felt: "#3f9a4c", feltAlt: "#45a252", sand: "#e3c98f", wood: "#b98552", water: "#2fb4cc", rail: "#d9a06b", rock: "#8b8178" };
const built = new Map();
const holeOf = (n) => {
  if (!built.has(n)) built.set(n, buildHole(HOLES[n]));
  return built.get(n);
};

export function createHoleMap(canvas, { onAim, onTick } = {}) {
  const g = canvas.getContext("2d");
  let hole = null, n = -1;
  let ball = { x: 0, z: 0 };
  let color = "#3ee0c5";
  let aim = 0;
  let enabled = false;
  let finger = null; // where the finger is, in tiles, while aiming
  let view = { scale: 1, ox: 0, oy: 0 };
  let queued = false;

  const toScreen = (x, z) => [view.ox + x * view.scale, view.oy + z * view.scale];
  const toHole = (px, py) => [(px - view.ox) / view.scale, (py - view.oy) / view.scale];

  function fit() {
    const r = canvas.getBoundingClientRect();
    const dpr = Math.min(3, devicePixelRatio || 1);
    const w = Math.max(1, Math.round(r.width * dpr)), h = Math.max(1, Math.round(r.height * dpr));
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    if (!hole) return;
    const pad = 10 * dpr;
    const scale = Math.min((w - pad * 2) / hole.W, (h - pad * 2) / hole.H);
    view = { scale, ox: w / 2, oy: h / 2, dpr };
  }

  function draw() {
    queued = false;
    fit();
    const w = canvas.width, h = canvas.height;
    g.clearRect(0, 0, w, h);
    if (!hole) return;
    const s = view.scale;
    // Each tile (the canvas's own background is the lawn around the hole).
    for (const t of hole.tiles) {
      if (t.kind === "void") continue;
      g.fillStyle = t.kind === "water" ? COLORS.water : t.surface === "sand" ? COLORS.sand : t.surface === "wood" ? COLORS.wood : t.level ? COLORS.feltAlt : COLORS.felt;
      g.beginPath();
      const corners = { full: [[0, 0], [1, 0], [1, 1], [0, 1]], sw: [[0, 0], [1, 1], [0, 1]], se: [[1, 0], [1, 1], [0, 1]], nw: [[0, 0], [1, 0], [0, 1]], ne: [[0, 0], [1, 0], [1, 1]] }[t.kind === "water" ? "full" : t.shape];
      for (const [u, v] of corners) g.lineTo(...toScreen(t.x0 + u, t.z0 + v));
      g.closePath();
      g.fill();
      if (t.ramp) arrow(t.x0 + 0.5, t.z0 + 0.5, { n: 0, e: Math.PI / 2, s: Math.PI, w: -Math.PI / 2 }[t.ramp], "rgba(255,255,255,0.35)");
      if (t.hill) {
        const [cx, cy] = toScreen(t.x0 + 0.5, t.z0 + 0.5);
        const rg = g.createRadialGradient(cx - s * 0.08, cy - s * 0.08, 0, cx, cy, s * 0.5);
        rg.addColorStop(0, "rgba(255,255,255,0.3)");
        rg.addColorStop(1, "rgba(255,255,255,0)");
        g.fillStyle = rg;
        g.fillRect(cx - s / 2, cy - s / 2, s, s);
      }
    }
    // Borders.
    g.strokeStyle = COLORS.rail;
    g.lineCap = "round";
    g.lineWidth = Math.max(2 * view.dpr, WALL_T * s);
    g.beginPath();
    for (const wl of hole.walls) {
      g.moveTo(...toScreen(wl.ax, wl.az));
      g.lineTo(...toScreen(wl.bx, wl.bz));
    }
    g.stroke();
    // Obstacles.
    for (const p of hole.parts) part(p);
    // The tee and the cup with its flag.
    g.fillStyle = "rgba(10,40,20,0.7)";
    const [tx, ty] = toScreen(hole.tee.x - 0.3, hole.tee.z - 0.15);
    g.fillRect(tx, ty, 0.6 * s, 0.3 * s);
    const [cx, cy] = toScreen(hole.cup.x, hole.cup.z);
    g.fillStyle = "#0b0d0a";
    g.beginPath();
    g.arc(cx, cy, Math.max(4 * view.dpr, CUP_RADIUS * s), 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#fff";
    g.lineWidth = 1.5 * view.dpr;
    g.stroke();
    g.beginPath();
    g.moveTo(cx, cy);
    g.lineTo(cx, cy - 0.9 * s);
    g.stroke();
    g.fillStyle = "#f6c945";
    g.beginPath();
    g.moveTo(cx, cy - 0.9 * s);
    g.lineTo(cx + 0.45 * s, cy - 0.76 * s);
    g.lineTo(cx, cy - 0.62 * s);
    g.fill();

    // The aim: to the first border, then the bounce.
    if (enabled) {
      const path = aimPath(hole, ball.x, ball.z, aim);
      g.save();
      g.lineCap = "round";
      g.setLineDash([0.12 * s, 0.14 * s]);
      g.lineWidth = Math.max(2.5 * view.dpr, 0.07 * s);
      g.strokeStyle = color;
      g.beginPath();
      g.moveTo(...toScreen(path[0].x, path[0].z));
      g.lineTo(...toScreen(path[1].x, path[1].z));
      g.stroke();
      if (path[2]) {
        g.globalAlpha = 0.45;
        g.beginPath();
        g.moveTo(...toScreen(path[1].x, path[1].z));
        g.lineTo(...toScreen(path[2].x, path[2].z));
        g.stroke();
      }
      g.restore();
      if (finger) {
        const [fx, fy] = toScreen(finger.x, finger.z);
        g.strokeStyle = "rgba(255,255,255,0.8)";
        g.lineWidth = 2 * view.dpr;
        g.beginPath();
        g.arc(fx, fy, 0.3 * s, 0, Math.PI * 2);
        g.stroke();
      }
    }
    // Your ball: never smaller than a fingertip can see.
    const [bx, by] = toScreen(ball.x, ball.z);
    const br = Math.max(6 * view.dpr, BALL_RADIUS * s * 1.4);
    g.fillStyle = "rgba(0,0,0,0.35)";
    g.beginPath();
    g.arc(bx + br * 0.2, by + br * 0.25, br, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = color;
    g.strokeStyle = "#fff";
    g.lineWidth = 2 * view.dpr;
    g.beginPath();
    g.arc(bx, by, br, 0, Math.PI * 2);
    g.fill();
    g.stroke();
  }

  function arrow(x, z, a, fill) {
    const [cx, cy] = toScreen(x, z);
    const s = view.scale;
    g.save();
    g.translate(cx, cy);
    g.rotate(a);
    g.fillStyle = fill;
    g.beginPath();
    g.moveTo(0, -0.3 * s);
    g.lineTo(0.22 * s, 0.05 * s);
    g.lineTo(-0.22 * s, 0.05 * s);
    g.fill();
    g.restore();
  }

  function part(p) {
    const s = view.scale;
    if (p.type === "bumper" || p.type === "rock") {
      const [x, y] = toScreen(p.x, p.z);
      g.fillStyle = p.type === "bumper" ? "#e0533a" : COLORS.rock;
      g.beginPath();
      g.arc(x, y, p.r * s, 0, Math.PI * 2);
      g.fill();
    } else if (p.type === "spinner") {
      // Where the bar sweeps (it turns all the time), and the post.
      const [x, y] = toScreen(p.x, p.z);
      g.strokeStyle = "rgba(240,180,80,0.7)";
      g.setLineDash([4 * view.dpr, 4 * view.dpr]);
      g.lineWidth = 1.5 * view.dpr;
      g.beginPath();
      g.arc(x, y, p.arm * s, 0, Math.PI * 2);
      g.stroke();
      g.setLineDash([]);
      const at = spinnerAt(p, performance.now() / 1000);
      g.strokeStyle = "#f2c14e";
      g.lineWidth = Math.max(3 * view.dpr, 0.14 * s);
      g.beginPath();
      g.moveTo(...toScreen(at.ax, at.az));
      g.lineTo(...toScreen(at.bx, at.bz));
      g.stroke();
      g.fillStyle = "#7b4a2a";
      g.beginPath();
      g.arc(x, y, 0.12 * s, 0, Math.PI * 2);
      g.fill();
    } else if (p.type === "slider") {
      // The crab's track (it walks to and fro along it).
      const [w, d] = p.size;
      const x0 = Math.min(p.a.x, p.b.x) - w / 2, x1 = Math.max(p.a.x, p.b.x) + w / 2;
      const z0 = Math.min(p.a.z, p.b.z) - d / 2, z1 = Math.max(p.a.z, p.b.z) + d / 2;
      const [sx, sy] = toScreen(x0, z0);
      g.fillStyle = "rgba(224,83,47,0.28)";
      g.fillRect(sx, sy, (x1 - x0) * s, (z1 - z0) * s);
      g.strokeStyle = "rgba(224,83,47,0.8)";
      g.lineWidth = 1.5 * view.dpr;
      g.strokeRect(sx, sy, (x1 - x0) * s, (z1 - z0) * s);
    } else if (p.type === "pipe") {
      // The two ends, and a dashed line between them.
      const [ax, ay] = toScreen(p.a.x, p.a.z), [bx, by] = toScreen(p.b.x, p.b.z);
      g.strokeStyle = "rgba(200,196,106,0.7)";
      g.setLineDash([5 * view.dpr, 5 * view.dpr]);
      g.lineWidth = 2 * view.dpr;
      g.beginPath();
      g.moveTo(ax, ay);
      g.lineTo(bx, by);
      g.stroke();
      g.setLineDash([]);
      for (const [x, y] of [[ax, ay], [bx, by]]) {
        g.fillStyle = "#0b0d0a";
        g.beginPath();
        g.arc(x, y, PIPE_RADIUS * s, 0, Math.PI * 2);
        g.fill();
        g.strokeStyle = "#c9c46a";
        g.stroke();
      }
      const { dx, dz } = pipeExit(p);
      arrow(p.b.x + dx * 0.55, p.b.z + dz * 0.55, Math.atan2(dx, -dz), "#f6c945");
    }
  }

  const redraw = () => {
    if (queued) return;
    queued = true;
    requestAnimationFrame(draw);
  };

  // Aim at the finger: the angle from the ball to where it is.
  function aimAt(e) {
    const r = canvas.getBoundingClientRect();
    const [x, z] = toHole((e.clientX - r.left) * view.dpr, (e.clientY - r.top) * view.dpr);
    finger = { x, z };
    const dx = x - ball.x, dz = z - ball.z;
    if (Math.hypot(dx, dz) < 0.25) return redraw();
    const next = Math.atan2(dx, -dz);
    const before = Math.round((aim * 180) / Math.PI / 5), after = Math.round((next * 180) / Math.PI / 5);
    aim = next;
    if (before !== after) onTick?.();
    onAim?.(aim);
    redraw();
  }
  let pointer = null;
  canvas.addEventListener("pointerdown", (e) => {
    if (!enabled) return;
    e.preventDefault();
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    pointer = e.pointerId;
    aimAt(e);
  });
  canvas.addEventListener("pointermove", (e) => { if (e.pointerId === pointer) aimAt(e); });
  const up = (e) => {
    if (e.pointerId !== pointer) return;
    pointer = null;
    finger = null;
    redraw();
  };
  canvas.addEventListener("pointerup", up);
  canvas.addEventListener("pointercancel", up);
  new ResizeObserver(redraw).observe(canvas);
  // The spinners turn: keep the picture moving gently while aiming.
  setInterval(() => { if (enabled && hole?.parts.some((p) => p.type === "spinner") && document.visibilityState === "visible") redraw(); }, 100);

  return {
    setHole(k) {
      if (k === n || !HOLES[k]) return;
      n = k;
      hole = holeOf(k);
      redraw();
    },
    setBall(x, z, c) {
      ball = { x, z };
      if (c) color = c;
      redraw();
    },
    setAim(a) {
      aim = a;
      redraw();
    },
    get aim() { return aim; },
    setEnabled(on) {
      enabled = on;
      canvas.classList.toggle("off", !on);
      redraw();
    },
    redraw,
  };
}

// The aim line: from the ball to the first border it meets, then off it (a bounce like a mirror,
// which is what a firm putt does). Points in tiles: [ball, first hit, end of the bounce].
export function aimPath(hole, x, z, angle, bounceLength = 2.5) {
  let dx = Math.sin(angle), dz = -Math.cos(angle);
  const start = { x: x + dx * BALL_RADIUS, z: z + dz * BALL_RADIUS };
  const hit = castRay(hole, start.x, start.z, dx, dz, 30);
  if (!hit) return [start, { x: start.x + dx * 30, z: start.z + dz * 30 }];
  const at = { x: start.x + dx * hit.t, z: start.z + dz * hit.t };
  const dot = dx * hit.nx + dz * hit.nz;
  dx -= 2 * dot * hit.nx;
  dz -= 2 * dot * hit.nz;
  const next = castRay(hole, at.x + dx * 0.01, at.z + dz * 0.01, dx, dz, bounceLength);
  const len = next ? next.t : bounceLength;
  return [start, at, { x: at.x + dx * len, z: at.z + dz * len }];
}

// The nearest border along a ray (the ball's edge touches it a little before the border's middle).
function castRay(hole, x, z, dx, dz, maxT) {
  let best = null;
  const pad = BALL_RADIUS + WALL_T / 2;
  for (const w of hole.walls) {
    const ex = w.bx - w.ax, ez = w.bz - w.az;
    const len = Math.hypot(ex, ez);
    let nx = -ez / len, nz = ex / len;
    if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; } // the side facing the ball
    // Move the border towards the ball by the ball's radius plus half its thickness.
    const ax = w.ax + nx * pad, az = w.az + nz * pad;
    const den = dx * ez - dz * ex;
    if (Math.abs(den) < 1e-9) continue;
    const t = ((ax - x) * ez - (az - z) * ex) / den;
    const s = ((ax - x) * dz - (az - z) * dx) / den;
    if (t > 1e-6 && t < maxT && s >= -0.02 && s <= 1.02 && (!best || t < best.t)) best = { t, nx, nz };
  }
  return best;
}
