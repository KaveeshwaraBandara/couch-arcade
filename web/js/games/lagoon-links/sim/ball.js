// One golf ball rolling over a hole: slopes, felt and sand, borders, the moving parts, pipes, water
// and the cup. Several small steps per game step, so a fast ball never jumps through a border.
//
// A ball's state:  rest (waiting for a putt) → roll → rest again, or
//                  cup (holed), water (back where it was putted from after a moment),
//                  pipe (inside a pipe, comes out the other end)
import {
  BALL_RADIUS, CUP_RADIUS, PIN_RADIUS, PIPE_RADIUS, MAX_PUTT, MIN_POWER, ROLL_DECEL, SAND_DECEL, DRAG,
  SLOPE_G, STOP_SPEED, WALL_BOUNCE, WALL_GRIP, BUMPER_BOUNCE, ROCK_BOUNCE, SUBSTEPS, CAPTURE_SPEED,
  LIP_SLOW, PIPE_TIME,
} from "../constants.js";
import { surface, groundAt, wallsNear, WALL_T } from "./course.js";
import { spinnerAt, sliderAt, pipeExit, SPINNER_T, HUB_R } from "./parts.js";

const WALL_R = BALL_RADIUS + WALL_T / 2;
const MAX_BALL_SPEED = MAX_PUTT * 1.25; // bumpers can't make a ball faster than this

export function createBall(x, z) {
  return { x, z, vx: 0, vz: 0, state: "rest", timer: 0, fromX: x, fromZ: z, overCup: false, pipe: -1, spin: 0 };
}

// The speed a putt of `power` (0..1) starts at. Speed goes with the square root of power, so on
// flat felt the ball rolls about as far as the power says: half power, half as far.
export const puttSpeed = (power) => MAX_PUTT * Math.sqrt(Math.max(MIN_POWER, Math.min(1, power)));

// Sends the ball off: `angle` in radians (0 = north, clockwise), `power` 0..1.
export function putt(ball, angle, power) {
  const v = puttSpeed(power);
  ball.vx = Math.sin(angle) * v;
  ball.vz = -Math.cos(angle) * v;
  ball.fromX = ball.x;
  ball.fromZ = ball.z;
  ball.state = "roll";
  ball.overCup = false;
}

const S = { h: 0, gx: 0, gz: 0 };

// Moves a ball on by dt seconds of the hole's clock `t`. Pushes what happened into `events`
// ({ kind: "wall" | "bumper" | "lip" | "cup" | "water" | "pipeIn" | "pipeOut" | "stop", power? }).
export function stepBall(ball, hole, t, dt, events) {
  if (ball.state === "pipe") {
    ball.timer -= dt;
    if (ball.timer <= 0) leavePipe(ball, hole, events);
    return;
  }
  if (ball.state === "cup" || ball.state === "water") { ball.timer += dt; return; }
  const h = dt / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i++) {
    const tt = t + i * h;
    if (ball.state === "rest") {
      // A resting ball can still be shoved by a spinner or a slider.
      if (hitParts(ball, hole, tt, events) > 0.05) ball.state = "roll";
      if (ball.state === "rest") continue;
    }
    if (!rollOnce(ball, hole, tt, h, events)) return;
  }
}

// One small step. Returns false once the ball has stopped rolling (holed, splashed, piped, rested).
function rollOnce(ball, hole, t, h, events) {
  surface(hole, ball.x, ball.z, S);
  const g = groundAt(hole, ball.x, ball.z);
  const decel = g.tile?.surface === "sand" ? SAND_DECEL : ROLL_DECEL;
  // Downhill pull, then rolling resistance against the way it's going (never past standing still).
  ball.vx -= SLOPE_G * S.gx * h;
  ball.vz -= SLOPE_G * S.gz * h;
  let speed = Math.hypot(ball.vx, ball.vz);
  if (speed > 0) {
    const k = Math.max(0, speed - decel * h) / speed * (1 - DRAG * h);
    ball.vx *= k;
    ball.vz *= k;
    speed *= k;
  }
  ball.x += ball.vx * h;
  ball.z += ball.vz * h;
  ball.spin += speed * h;

  hitWalls(ball, hole, events);
  hitParts(ball, hole, t, events);
  hitPin(ball, hole);
  if (ball.state !== "roll") return false;

  // The cup: slow enough over it and the ball drops; too fast and it rattles over the lip.
  const dc = Math.hypot(ball.x - hole.cup.x, ball.z - hole.cup.z);
  if (dc < CUP_RADIUS) {
    const v = Math.hypot(ball.vx, ball.vz);
    // Straight at the middle it can be quicker and still drop; across the edge it must be slower.
    const off = v > 1e-6 ? Math.abs((ball.x - hole.cup.x) * ball.vz - (ball.z - hole.cup.z) * ball.vx) / v : 0;
    if (v < CAPTURE_SPEED * (1 - 0.6 * (off / CUP_RADIUS) ** 2)) {
      ball.state = "cup";
      ball.timer = 0;
      ball.vx = ball.vz = 0;
      events.push({ kind: "cup" });
      return false;
    }
    if (!ball.overCup) {
      ball.overCup = true;
      // The lip throws it off line, more the further from the middle it crossed.
      const side = (ball.x - hole.cup.x) * ball.vz - (ball.z - hole.cup.z) * ball.vx; // which side of the middle
      const turn = Math.max(-0.4, Math.min(0.4, (side / (v * CUP_RADIUS)) * 0.35));
      const c = Math.cos(turn) * LIP_SLOW, s = Math.sin(turn) * LIP_SLOW;
      [ball.vx, ball.vz] = [ball.vx * c - ball.vz * s, ball.vx * s + ball.vz * c];
      events.push({ kind: "lip", power: v / MAX_PUTT });
    }
  } else if (dc > CUP_RADIUS + BALL_RADIUS) ball.overCup = false;

  // Into a pipe's mouth.
  for (const p of hole.parts) {
    if (p.type !== "pipe") continue;
    if (Math.hypot(ball.x - p.a.x, ball.z - p.a.z) < PIPE_RADIUS - BALL_RADIUS * 0.4) {
      ball.state = "pipe";
      ball.pipe = p.id;
      ball.timer = PIPE_TIME;
      ball.pipeSpeed = Math.hypot(ball.vx, ball.vz);
      ball.x = p.a.x;
      ball.z = p.a.z;
      ball.vx = ball.vz = 0;
      events.push({ kind: "pipeIn" });
      return false;
    }
  }

  // Off the felt: into the water (or, if it somehow got past a border, off the course).
  const under = groundAt(hole, ball.x, ball.z);
  if (under.kind !== "floor") {
    ball.state = "water";
    ball.timer = 0;
    events.push({ kind: "water", splash: under.kind === "water" });
    return false;
  }

  // Stopped: slow, and on a slope gentle enough for the felt to hold it.
  const v = Math.hypot(ball.vx, ball.vz);
  surface(hole, ball.x, ball.z, S);
  if (v < STOP_SPEED && SLOPE_G * Math.hypot(S.gx, S.gz) < decel) {
    ball.vx = ball.vz = 0;
    ball.state = "rest";
    events.push({ kind: "stop" });
    return false;
  }
  return true;
}

function hitWalls(ball, hole, events) {
  for (const i of wallsNear(hole, ball.x, ball.z)) {
    const w = hole.walls[i];
    const q = closestOnSegment(ball.x, ball.z, w.ax, w.az, w.bx, w.bz);
    const hit = bounce(ball, q.x, q.z, WALL_R, WALL_BOUNCE, 0, 0, WALL_GRIP);
    if (hit > 0.4) events.push({ kind: "wall", power: Math.min(1, hit / MAX_PUTT) });
  }
}

// Spinners, sliders, bumpers and rocks. Returns how hard the hardest hit was.
function hitParts(ball, hole, t, events) {
  let hardest = 0;
  for (const p of hole.parts) {
    let hit = 0;
    if (p.type === "spinner") {
      const s = spinnerAt(p, t);
      const q = closestOnSegment(ball.x, ball.z, s.ax, s.az, s.bx, s.bz);
      // The bar's speed where it touches the ball (it turns round the post).
      const rx = q.x - p.x, rz = q.z - p.z;
      hit = bounce(ball, q.x, q.z, BALL_RADIUS + SPINNER_T, 0.6, -s.omega * rz, s.omega * rx, 0.9);
      hit = Math.max(hit, bounce(ball, p.x, p.z, BALL_RADIUS + HUB_R, 0.6, 0, 0, 0.9));
      if (hit > 0.3) events.push({ kind: "wall", power: Math.min(1, hit / MAX_PUTT) });
    } else if (p.type === "slider") {
      const s = sliderAt(p, t);
      const qx = Math.max(s.x - s.hw, Math.min(s.x + s.hw, ball.x));
      const qz = Math.max(s.z - s.hd, Math.min(s.z + s.hd, ball.z));
      if (qx === ball.x && qz === ball.z) {
        // Inside the crate (it slid onto the ball): out through the nearest side.
        const pen = [[s.x + s.hw - ball.x, 1, 0], [ball.x - (s.x - s.hw), -1, 0], [s.z + s.hd - ball.z, 0, 1], [ball.z - (s.z - s.hd), 0, -1]];
        pen.sort((a, b) => a[0] - b[0]);
        ball.x += pen[0][1] * (pen[0][0] + BALL_RADIUS);
        ball.z += pen[0][2] * (pen[0][0] + BALL_RADIUS);
        ball.vx = s.vx;
        ball.vz = s.vz;
        hit = Math.hypot(s.vx, s.vz);
      } else hit = bounce(ball, qx, qz, BALL_RADIUS, 0.65, s.vx, s.vz, 0.9);
      if (hit > 0.3) events.push({ kind: "wall", power: Math.min(1, hit / MAX_PUTT) });
    } else if (p.type === "bumper" || p.type === "rock") {
      const bumper = p.type === "bumper";
      hit = bounce(ball, p.x, p.z, BALL_RADIUS + p.r, bumper ? BUMPER_BOUNCE : ROCK_BOUNCE, 0, 0, 0.95);
      if (hit > 0.2) events.push({ kind: bumper ? "bumper" : "wall", power: Math.min(1, hit / MAX_PUTT), part: p.id });
    }
    hardest = Math.max(hardest, hit);
  }
  const v = Math.hypot(ball.vx, ball.vz);
  if (v > MAX_BALL_SPEED) { ball.vx *= MAX_BALL_SPEED / v; ball.vz *= MAX_BALL_SPEED / v; }
  return hardest;
}

// The flagstick: a hard, dead bounce (a fast ball that hits it often drops in after).
function hitPin(ball, hole) {
  bounce(ball, hole.cup.x, hole.cup.z, BALL_RADIUS + PIN_RADIUS, 0.25, 0, 0, 0.8);
}

// Pushes the ball out of a circle of radius r round (qx, qz) and bounces it off, against something
// moving at (ovx, ovz). Returns how fast it hit (0 if it didn't).
function bounce(ball, qx, qz, r, restitution, ovx, ovz, grip) {
  const dx = ball.x - qx, dz = ball.z - qz;
  const d = Math.hypot(dx, dz);
  if (d >= r) return 0;
  const nx = d > 1e-9 ? dx / d : 0, nz = d > 1e-9 ? dz / d : -1;
  ball.x = qx + nx * r;
  ball.z = qz + nz * r;
  const rvx = ball.vx - ovx, rvz = ball.vz - ovz;
  const vn = rvx * nx + rvz * nz;
  if (vn >= 0) return 0;
  const tx = rvx - vn * nx, tz = rvz - vn * nz;
  ball.vx = -vn * restitution * nx + tx * grip + ovx;
  ball.vz = -vn * restitution * nz + tz * grip + ovz;
  return -vn;
}

function closestOnSegment(px, pz, ax, az, bx, bz) {
  const dx = bx - ax, dz = bz - az;
  const len2 = dx * dx + dz * dz || 1;
  const s = Math.max(0, Math.min(1, ((px - ax) * dx + (pz - az) * dz) / len2));
  return { x: ax + dx * s, z: az + dz * s };
}

function leavePipe(ball, hole, events) {
  const p = hole.parts.find((q) => q.id === ball.pipe);
  if (!p) { ball.state = "rest"; return; }
  const { dx, dz } = pipeExit(p);
  const v = Math.max(1.6, (ball.pipeSpeed ?? 0) * 0.85);
  ball.x = p.b.x + dx * (PIPE_RADIUS + BALL_RADIUS * 0.5);
  ball.z = p.b.z + dz * (PIPE_RADIUS + BALL_RADIUS * 0.5);
  ball.vx = dx * v;
  ball.vz = dz * v;
  ball.state = "roll";
  ball.pipe = -1;
  events.push({ kind: "pipeOut" });
}

// Where a putt from (x, z) ends up, rolled forward on the hole's clock from `t`, without touching
// the real ball. For the computer players' planning and the tests. Gives up after `maxTime`.
export function simulatePutt(hole, x, z, angle, power, t = 0, maxTime = 25) {
  const ball = createBall(x, z);
  putt(ball, angle, power);
  const events = [];
  const dt = 1 / 60;
  let time = 0;
  while (time < maxTime) {
    stepBall(ball, hole, t + time, dt, events);
    time += dt;
    if (ball.state === "rest" || ball.state === "cup" || ball.state === "water") break;
  }
  return { ball, events, time };
}
