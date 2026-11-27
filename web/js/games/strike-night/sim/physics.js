// One throw's physics: the ball rolling down the lane and curving, dropping into a gutter, and
// knocking pins that knock other pins. Everything is a circle on the lane seen from above (2D);
// the renderer turns "falling" pins into pins tipping over. Runs only on the host.
import {
  LANE_HALF, GUTTER_WIDTH, DECK_Z, PIT_Z,
  BALL_RADIUS, BALL_MASS, AIM_RANGE, MIN_SPEED, MAX_SPEED, MIN_THROW, BALL_SLOWDOWN, RELEASE_WOBBLE_SOFT, RELEASE_WOBBLE_HARD,
  HOOK, HOOK_REF_SPEED, HOOK_START_Z, HOOK_FULL_Z,
  PIN_RADIUS, FALLEN_PIN_RADIUS, PIN_MASS, TOPPLE_SPEED, PIN_FALL_TIME, PIN_FRICTION, FALLEN_PIN_FRICTION,
  BALL_PIN_BOUNCE, PIN_PIN_BOUNCE, WALL_BOUNCE, COLLISION_JITTER, SUBSTEPS, SETTLED_SPEED,
} from "../constants.js";

const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const WALL = LANE_HALF + GUTTER_WIDTH; // the kickback walls beside the pin deck

// A new ball. speed 0…1 (how hard the swing was), curve -1…1 (+ hooks right), aim -1…1 (where it
// starts). `rand` (seeded, on the host) adds the small wobble every real release has.
export function launchBall({ aim = 0, speed = 0.5, curve = 0 }, rand = () => 0.5) {
  const s = clamp(speed, MIN_THROW, 1);
  const k = (s - MIN_THROW) / (1 - MIN_THROW);
  const vz = MIN_SPEED + (MAX_SPEED - MIN_SPEED) * k;
  // rand() + rand() − 1 is a bell-ish curve: small wobbles are common, big ones rare.
  const wobble = (rand() + rand() - 1) * 1.7 * (RELEASE_WOBBLE_SOFT + (RELEASE_WOBBLE_HARD - RELEASE_WOBBLE_SOFT) * k);
  return {
    x: clamp(aim, -1, 1) * AIM_RANGE, z: 0,
    vx: vz * Math.tan((wobble * Math.PI) / 180), vz,
    curve: clamp(curve, -1, 1),
    gutter: 0, // -1 or 1 once it has dropped into the left or right gutter
    gone: false, // dropped into the pit at the end of the lane
    roll: 0, // distance rolled, so the renderer can spin it
  };
}

// Moves the ball and pins on by dt seconds. `rand` is a seeded random function (the host's).
// Things worth a sound or a buzz are added to `events`.
export function stepThrow(ball, pins, dt, rand, events) {
  const h = dt / SUBSTEPS;
  for (let i = 0; i < SUBSTEPS; i++) {
    moveBall(ball, h, events);
    for (const p of pins) movePin(p, h);
    if (!ball.gone && !ball.gutter) {
      for (const p of pins) {
        if (p.state === "gone") continue;
        const j = collide(ball, BALL_RADIUS, BALL_MASS, p, pinRadius(p), PIN_MASS, BALL_PIN_BOUNCE, rand);
        if (j) knocked(p, events);
      }
    }
    for (let a = 0; a < pins.length; a++) {
      for (let b = a + 1; b < pins.length; b++) {
        const pa = pins[a], pb = pins[b];
        if (pa.state === "gone" || pb.state === "gone" || (still(pa) && still(pb))) continue;
        if (collide(pa, pinRadius(pa), PIN_MASS, pb, pinRadius(pb), PIN_MASS, PIN_PIN_BOUNCE, rand)) {
          knocked(pa, events);
          knocked(pb, events);
        }
      }
    }
  }
  for (const p of pins) {
    if (p.state === "falling") {
      p.fall = Math.min(1, p.fall + dt / PIN_FALL_TIME);
      if (p.fall >= 1) p.state = "down";
    }
    p.wobble = Math.max(0, p.wobble - dt * 2.5);
  }
}

// True once nothing on the deck is moving or still tipping over.
export function pinsSettled(pins) {
  return pins.every((p) => p.state === "gone" || (p.state !== "falling" && Math.hypot(p.vx, p.vz) < SETTLED_SPEED));
}

const pinRadius = (p) => (p.state === "up" ? PIN_RADIUS : FALLEN_PIN_RADIUS);
const still = (p) => p.vx === 0 && p.vz === 0;

function moveBall(ball, h, events) {
  if (ball.gone) return;
  if (!ball.gutter) {
    // The curve builds as the ball grips the back end (and keeps driving it through the pins).
    const grip = clamp((ball.z - HOOK_START_Z) / (HOOK_FULL_Z - HOOK_START_Z), 0, 1);
    ball.vx += ball.curve * HOOK * grip * (ball.vz / HOOK_REF_SPEED) * h;
  }
  const speed = Math.hypot(ball.vx, ball.vz);
  if (speed > 0) {
    const k = Math.max(0, speed - BALL_SLOWDOWN * h) / speed;
    ball.vx *= k;
    ball.vz *= k;
  }
  ball.x += ball.vx * h;
  ball.z += ball.vz * h;
  ball.roll += speed * h;
  if (!ball.gutter && ball.z < DECK_Z && Math.abs(ball.x) > LANE_HALF) {
    // Over the edge: it rolls the rest of the way down the gutter and can't reach the pins.
    ball.gutter = Math.sign(ball.x);
    ball.x = ball.gutter * (LANE_HALF + GUTTER_WIDTH / 2);
    ball.vx = 0;
    events.push({ kind: "gutter" });
  }
  if (Math.abs(ball.x) > WALL - BALL_RADIUS && !ball.gutter) {
    ball.x = Math.sign(ball.x) * (WALL - BALL_RADIUS);
    ball.vx = -ball.vx * WALL_BOUNCE;
  }
  if (ball.z > PIT_Z || ball.vz <= 0) {
    ball.gone = true;
    events.push({ kind: "pit" });
  }
}

function movePin(p, h) {
  if (p.state === "gone" || still(p)) return;
  const speed = Math.hypot(p.vx, p.vz);
  const slow = (p.state === "up" ? PIN_FRICTION : FALLEN_PIN_FRICTION) * h;
  if (speed <= slow) { p.vx = p.vz = 0; return; }
  p.vx *= (speed - slow) / speed;
  p.vz *= (speed - slow) / speed;
  p.x += p.vx * h;
  p.z += p.vz * h;
  if (p.state === "up" && Math.abs(p.x) > LANE_HALF) topple(p); // pushed off the deck into the gutter
  const wall = WALL - pinRadius(p);
  if (Math.abs(p.x) > wall) {
    p.x = Math.sign(p.x) * wall;
    p.vx = -p.vx * WALL_BOUNCE;
  }
  if (p.z > PIT_Z) { p.state = "gone"; p.vx = p.vz = 0; }
}

// A standing pin that was just hit: fast enough and it falls over, otherwise it wobbles.
function knocked(p, events) {
  if (p.state !== "up") return;
  const speed = Math.hypot(p.vx, p.vz);
  if (speed > TOPPLE_SPEED) {
    topple(p);
    events.push({ kind: "pin", n: p.n, power: Math.min(1, speed / 900) });
  } else {
    p.wobble = Math.min(1, p.wobble + speed / TOPPLE_SPEED);
  }
}

function topple(p) {
  p.state = "falling";
  p.fall = 0;
  p.dir = Math.atan2(p.vx, p.vz);
}

// Two circles bouncing off each other. Returns the impulse (0 if they didn't hit).
function collide(a, ra, ma, b, rb, mb, bounce, rand) {
  const dx = b.x - a.x, dz = b.z - a.z;
  const r = ra + rb;
  const d2 = dx * dx + dz * dz;
  if (d2 >= r * r) return 0;
  const d = Math.sqrt(d2) || 0.001;
  const nx = dx / d, nz = dz / d;
  // Push them apart (the lighter one moves more) so they never stay inside each other.
  const ia = 1 / ma, ib = 1 / mb;
  const push = (r - d) / (ia + ib);
  a.x -= nx * push * ia; a.z -= nz * push * ia;
  b.x += nx * push * ib; b.z += nz * push * ib;
  const closing = (b.vx - a.vx) * nx + (b.vz - a.vz) * nz;
  if (closing >= 0) return 0; // already moving apart
  // A tiny random turn of the hit direction: real pins never meet perfectly.
  const turn = (rand() * 2 - 1) * COLLISION_JITTER;
  const jx = nx * Math.cos(turn) - nz * Math.sin(turn);
  const jz = nx * Math.sin(turn) + nz * Math.cos(turn);
  const j = (-(1 + bounce) * closing) / (ia + ib);
  a.vx -= jx * j * ia; a.vz -= jz * j * ia;
  b.vx += jx * j * ib; b.vz += jz * j * ib;
  return j;
}
