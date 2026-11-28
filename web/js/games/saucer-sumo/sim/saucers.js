// How saucers move and bump: driving from the stick, dashing, bracing, knocking each other about,
// and falling off when there's no floor under them. Flat 2D physics (x across, z toward the
// camera), plus a height for falling. No DOM: runs in Node for the tests.
import {
  SAUCER_RADIUS, ACCEL, DRAG, MASS, RESTITUTION, POP, DASH_SPEED, DASH_TIME, DASH_MASS, DASH_HIT,
  DASH_COOLDOWN, BRACE_MASS, BRACE_ACCEL, BRACE_MAX, BRACE_REFILL, STICK_DEADZONE, FALL_GRAVITY,
} from "../constants.js";
import { solidAt } from "./arena.js";

export function createSaucer(pid, x, z, face) {
  return {
    pid, x, z, y: 0, vx: 0, vz: 0, vy: 0, face,
    alive: true, falling: false, fallT: 0,
    dashT: 0, dashCd: 0, bracing: false, braceBar: 1, braceSpent: false,
    lastHit: null, // { by, at }: who last bumped us, and when (round seconds)
  };
}

export const massOf = (s) => (s.bracing ? BRACE_MASS : s.dashT > 0 ? DASH_MASS : MASS);

// One step of one saucer under its controls: input { x, y (stick, -1..1, y up), dash (pressed
// since last step), brace (held) }. Pushes "dash" to events.
export function drive(s, input, dt, events) {
  let ax = input.x ?? 0, az = -(input.y ?? 0);
  let mag = Math.hypot(ax, az);
  if (mag < STICK_DEADZONE) { ax = az = 0; mag = 0; }
  else if (mag > 1) { ax /= mag; az /= mag; mag = 1; }

  // Run the brace bar dry and you have to let go before you can brace again (no flickering
  // half-brace from holding the button on an empty bar).
  if (!input.brace) s.braceSpent = false;
  else if (s.braceBar <= 0) s.braceSpent = true;
  s.bracing = !!input.brace && !s.braceSpent;
  s.braceBar = s.bracing ? Math.max(0, s.braceBar - dt / BRACE_MAX) : Math.min(1, s.braceBar + BRACE_REFILL * dt);
  const accel = ACCEL * (s.bracing ? BRACE_ACCEL : 1);
  s.vx += ax * accel * dt;
  s.vz += az * accel * dt;

  s.dashCd = Math.max(0, s.dashCd - dt);
  s.dashT = Math.max(0, s.dashT - dt);
  if (input.dash && s.dashCd <= 0 && !s.bracing) {
    // Dash where the stick points, or straight ahead if it's let go.
    const dx = mag > 0.2 ? ax / mag : Math.cos(s.face), dz = mag > 0.2 ? az / mag : Math.sin(s.face);
    s.vx += dx * DASH_SPEED;
    s.vz += dz * DASH_SPEED;
    s.dashT = DASH_TIME;
    s.dashCd = DASH_COOLDOWN;
    events.push({ kind: "dash", pid: s.pid });
  }

  const drag = Math.exp(-DRAG * dt);
  s.vx *= drag;
  s.vz *= drag;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  // Turn smoothly to face where it's going (or where the stick points when barely moving).
  const speed = Math.hypot(s.vx, s.vz);
  const want = speed > 0.6 ? Math.atan2(s.vz, s.vx) : mag > 0.3 ? Math.atan2(az, ax) : s.face;
  let d = want - s.face;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  s.face += d * Math.min(1, dt * 10);
}

// Bumps between every pair of saucers on the floor. Hits push both apart (heavier ones less), a
// bit harder than a plain bounce; a dashing saucer hits harder still. Pushes "bump" to events.
export function collide(saucers, time, events) {
  const R2 = SAUCER_RADIUS * 2;
  for (let i = 0; i < saucers.length; i++) {
    const a = saucers[i];
    if (!a.alive || a.falling) continue;
    for (let j = i + 1; j < saucers.length; j++) {
      const b = saucers[j];
      if (!b.alive || b.falling) continue;
      const dx = b.x - a.x, dz = b.z - a.z;
      const d = Math.hypot(dx, dz);
      if (d >= R2) continue;
      const nx = d > 1e-6 ? dx / d : 1, nz = d > 1e-6 ? dz / d : 0;
      const ma = massOf(a), mb = massOf(b);
      // Push them apart so they're just touching (the lighter one moves more).
      const overlap = R2 - d;
      a.x -= nx * overlap * (mb / (ma + mb));
      a.z -= nz * overlap * (mb / (ma + mb));
      b.x += nx * overlap * (ma / (ma + mb));
      b.z += nz * overlap * (ma / (ma + mb));
      const closing = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
      if (closing >= 0) continue; // already moving apart
      const kick = (1 + POP) * (a.dashT > 0 || b.dashT > 0 ? DASH_HIT : 1);
      const impulse = (-(1 + RESTITUTION) * closing * kick) / (1 / ma + 1 / mb);
      a.vx -= (impulse / ma) * nx;
      a.vz -= (impulse / ma) * nz;
      b.vx += (impulse / mb) * nx;
      b.vz += (impulse / mb) * nz;
      a.lastHit = { by: b.pid, at: time };
      b.lastHit = { by: a.pid, at: time };
      events.push({
        kind: "bump", a: a.pid, b: b.pid, power: Math.round(Math.min(1, -closing / 15) * 100) / 100,
        x: Math.round((a.x + nx * SAUCER_RADIUS) * 100) / 100, z: Math.round((a.z + nz * SAUCER_RADIUS) * 100) / 100,
      });
    }
  }
}

// Off the edge (or over a fallen tile): start falling. A falling saucer keeps drifting outward
// and drops. Returns true once it has fallen long enough to be out.
export function fall(s, tiles, dt, events) {
  if (!s.falling && !solidAt(tiles, s.x, s.z)) {
    s.falling = true;
    s.fallT = 0;
    s.bracing = false;
    events.push({ kind: "fall", pid: s.pid });
  }
  if (!s.falling) return false;
  s.fallT += dt;
  s.vy -= FALL_GRAVITY * dt;
  s.y += s.vy * dt;
  const drag = Math.exp(-0.6 * dt);
  s.vx *= drag;
  s.vz *= drag;
  s.x += s.vx * dt;
  s.z += s.vz * dt;
  return true;
}
