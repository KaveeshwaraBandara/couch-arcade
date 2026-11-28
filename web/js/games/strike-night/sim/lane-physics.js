// One lane's physics: a real 3D rigid-body world (Rapier) with the ball, ten pins shaped like
// regulation pins, the lane, gutters, kickbacks and the pit. The ball rolls and hooks, pins
// tumble, fly and take out their neighbours, and they bounce back off the side boards.
//
// Runs only on the host (remote screens get snapshots). No DOM. Rapier is passed in, so this
// works the same in the browser and in Node tests:
//
//   const phys = createLanePhysics(RAPIER)
//   phys.setPins(pins)          put the standing pins where they are (upright), take away the rest
//   phys.launch(throw, rand)    let go of the ball; returns its plain state
//   phys.step(ball, pins, dt, events)   move everything on by dt, and copy positions into ball and pins
//   phys.settled()              true once no pin is moving
//
// The game keeps plain objects (cm, as in constants.js) and this file keeps the engine's bodies
// (metres). Each pin: { n, x, y, z, q: [x, y, z, w], state: "up" | "down" | "gone", hit }.
import { gutterProfile } from "./lane-shape.js";
import {
  LANE_HALF, GUTTER_WIDTH, GUTTER_DEPTH, DECK_Z, DECK_END_Z, PIT_DEPTH, PIT_LENGTH,
  KICKBACK_FROM_Z, KICKBACK_HEIGHT, DIVIDER_HEIGHT, MASKING_HEIGHT,
  BALL_RADIUS, BALL_MASS, AIM_RANGE, MIN_SPEED, MAX_SPEED, MIN_THROW, BALL_SLOWDOWN,
  RELEASE_WOBBLE_SOFT, RELEASE_WOBBLE_HARD, HOOK, HOOK_REF_SPEED, HOOK_START_Z, HOOK_FULL_Z,
  PIN_MASS, PIN_PROFILE, PIN_NECK, STANDING_TILT, KNOCKED_TILT, FRICTION, BOUNCE,
  PIN_DAMPING, PHYSICS_STEPS, SETTLED_SPEED,
} from "../constants.js";

const M = 0.01; // centimetres → metres
const clamp = (v, lo, hi) => Math.max(lo, Math.min(hi, v));
const OUTER = LANE_HALF + GUTTER_WIDTH; // the outer edge of each gutter
const COS_STANDING = Math.cos((STANDING_TILT * Math.PI) / 180);
const COS_KNOCKED = Math.cos((KNOCKED_TILT * Math.PI) / 180);
// Impacts harder than this (newtons, peak) make a sound. A resting pin presses ~15 N.
const CLACK_FORCE = 180;
const CLACK_FULL = 6000; // … and this hard is as loud as it gets
const CLACK_GAP = 0.07; // seconds before the same two things can clack again

// How tilted a pin is: the "up" component of its own up axis (1 = straight up).
export const uprightness = (q) => 1 - 2 * (q[0] * q[0] + q[2] * q[2]);

export function createLanePhysics(R) {
  const world = new R.World({ x: 0, y: -9.81, z: 0 });
  world.timestep = 1 / (60 * PHYSICS_STEPS);
  // Solid contacts for fast, light pins (the defaults are tuned for bigger, slower things).
  world.integrationParameters.numSolverIterations = 8;
  const queue = new R.EventQueue(true);
  const tags = new Map(); // collider handle → { kind: "lane" | "deck" | "gutter" | "wall" | "pit" | "pin" | "ball", n }

  // ---------- The lane ----------
  const fixed = world.createRigidBody(R.RigidBodyDesc.fixed());
  // A box from (x0, y0, z0) to (x1, y1, z1) in cm, made of `kind` (for friction, bounce, sounds).
  function box(kind, x0, x1, y0, y1, z0, z1) {
    const d = R.ColliderDesc.cuboid(((x1 - x0) / 2) * M, ((y1 - y0) / 2) * M, ((z1 - z0) / 2) * M)
      .setTranslation(((x0 + x1) / 2) * M, ((y0 + y1) / 2) * M, ((z0 + z1) / 2) * M)
      .setFriction(FRICTION[kind] ?? FRICTION.wall)
      .setRestitution(BOUNCE[kind] ?? BOUNCE.wall)
      .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS)
      .setContactForceEventThreshold(CLACK_FORCE);
    const c = world.createCollider(d, fixed);
    tags.set(c.handle, { kind });
    return c;
  }
  const PIT_END = DECK_END_Z + PIT_LENGTH;
  // The lane and pin deck are one board: a seam between two boxes would bump the ball.
  box("lane", -LANE_HALF, LANE_HALF, -20, 0, -300, DECK_END_Z);
  // Each gutter: the same smooth channel the 3D view draws, so a ball that drops in stays in.
  for (const s of [-1, 1]) {
    const profile = gutterProfile();
    const verts = [], idx = [];
    for (const z of [-300, DECK_END_Z]) for (const [x, y] of profile) verts.push(s * x * M, y * M, z * M);
    const n = profile.length;
    for (let i = 0; i < n - 1; i++) {
      const a = i, b = i + 1, c = n + i, d = n + i + 1;
      if (s > 0) idx.push(a, c, b, b, c, d); else idx.push(a, b, c, b, d, c);
    }
    const c = world.createCollider(
      R.ColliderDesc.trimesh(new Float32Array(verts), new Uint32Array(idx)).setFriction(FRICTION.gutter).setRestitution(BOUNCE.gutter)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(CLACK_FORCE),
      fixed,
    );
    tags.set(c.handle, { kind: "gutter" });
    // The low divider beside the gutter, then the tall kickback boards beside the pins.
    box("wall", s > 0 ? OUTER : -OUTER - 12, s > 0 ? OUTER + 12 : -OUTER, -GUTTER_DEPTH, DIVIDER_HEIGHT, -300, KICKBACK_FROM_Z);
    box("wall", s > 0 ? OUTER : -OUTER - 4, s > 0 ? OUTER + 4 : -OUTER, -PIT_DEPTH, KICKBACK_HEIGHT, KICKBACK_FROM_Z, PIT_END);
  }
  // The pit behind the deck, its padded back wall, and the masking unit over the pins.
  box("pit", -OUTER - 4, OUTER + 4, -PIT_DEPTH - 20, -PIT_DEPTH, DECK_END_Z, PIT_END);
  box("pit", -OUTER - 4, OUTER + 4, -PIT_DEPTH, KICKBACK_HEIGHT + 40, PIT_END, PIT_END + 20);
  box("pit", -OUTER - 4, OUTER + 4, MASKING_HEIGHT, MASKING_HEIGHT + 20, KICKBACK_FROM_Z, PIT_END);

  // ---------- The pins ----------
  // Two convex parts (body, and neck + head) traced from the regulation outline, so a pin leans,
  // rocks on its narrow base and rolls on its side like a real one.
  const SEG = 12;
  function hull(from, to) {
    const pts = [];
    for (const [h, r] of PIN_PROFILE) {
      if (h < from - 1e-6 || h > to + 1e-6) continue;
      if (r === 0) { pts.push(0, h * M, 0); continue; }
      for (let i = 0; i < SEG; i++) {
        const a = (i / SEG) * Math.PI * 2;
        pts.push(Math.cos(a) * r * M, h * M, Math.sin(a) * r * M);
      }
    }
    return new Float32Array(pts);
  }
  const lowerPts = hull(0, PIN_NECK), upperPts = hull(PIN_NECK, 40);
  const pinBodies = [];
  for (let n = 1; n <= 10; n++) {
    const body = world.createRigidBody(R.RigidBodyDesc.dynamic().setCanSleep(true).setCcdEnabled(true).setAngularDamping(PIN_DAMPING.turn).setLinearDamping(PIN_DAMPING.move));
    const parts = [R.ColliderDesc.convexHull(lowerPts), R.ColliderDesc.convexHull(upperPts)];
    for (const d of parts) {
      d.setFriction(FRICTION.pin).setRestitution(BOUNCE.pin).setDensity(1)
        .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(CLACK_FORCE);
      const c = world.createCollider(d, body);
      tags.set(c.handle, { kind: "pin", n });
    }
    // Set the real weight; Rapier keeps the centre of mass from the shapes (low in the belly).
    const raw = body.mass();
    for (let i = 0; i < body.numColliders(); i++) body.collider(i).setDensity(PIN_MASS / raw);
    body.setEnabled(false);
    pinBodies.push(body);
  }

  // ---------- The ball ----------
  const ballBody = world.createRigidBody(R.RigidBodyDesc.dynamic().setCcdEnabled(true).setLinearDamping(BALL_SLOWDOWN).setCanSleep(false));
  const ballVolume = (4 / 3) * Math.PI * (BALL_RADIUS * M) ** 3;
  const ballCollider = world.createCollider(
    R.ColliderDesc.ball(BALL_RADIUS * M).setDensity(BALL_MASS / ballVolume).setFriction(FRICTION.ball).setRestitution(BOUNCE.ball)
      .setActiveEvents(R.ActiveEvents.CONTACT_FORCE_EVENTS).setContactForceEventThreshold(CLACK_FORCE),
    ballBody,
  );
  tags.set(ballCollider.handle, { kind: "ball" });
  ballBody.setEnabled(false);

  let ballState = null; // the plain ball the game holds, while one is rolling
  let time = 0;
  const lastClack = new Map(); // "a|b" → time

  // ---------- Placing pins ----------
  function setPins(pins) {
    pins.forEach((p, i) => {
      const body = pinBodies[i];
      if (p.state === "gone") { body.setEnabled(false); return; }
      if (p.state === "up") {
        // Standing pins go back upright where they stood, as the pinsetter puts them down.
        p.y = 0;
        p.q = [0, 0, 0, 1];
        p.hit = false;
      }
      p.sx = p.x; // where it stood when this ball was let go (to tell when it has been moved)
      p.sz = p.z;
      body.setEnabled(true);
      body.setTranslation({ x: p.x * M, y: p.y * M + 0.0005, z: p.z * M }, true);
      body.setRotation({ x: p.q[0], y: p.q[1], z: p.q[2], w: p.q[3] }, true);
      body.setLinvel({ x: 0, y: 0, z: 0 }, true);
      body.setAngvel({ x: 0, y: 0, z: 0 }, true);
      // (Not put to sleep here: a sleeping body's collision shape isn't moved until it wakes.)
    });
  }

  // ---------- Letting go of the ball ----------
  // speed 0…1 (how hard the swing was), curve -1…1 (+ hooks right), aim -1…1 (where it's let
  // go). `rand` (seeded, on the host) adds the small wobble every real release has.
  function launch({ aim = 0, speed = 0.5, curve = 0 }, rand = () => 0.5) {
    const s = clamp(speed, MIN_THROW, 1);
    const k = (s - MIN_THROW) / (1 - MIN_THROW);
    const vz = (MIN_SPEED + (MAX_SPEED - MIN_SPEED) * k) * M;
    // rand() + rand() − 1 is a bell-ish curve: small wobbles are common, big ones rare.
    const wobble = (rand() + rand() - 1) * 1.7 * (RELEASE_WOBBLE_SOFT + (RELEASE_WOBBLE_HARD - RELEASE_WOBBLE_SOFT) * k);
    const vx = vz * Math.tan((wobble * Math.PI) / 180);
    const r = BALL_RADIUS * M;
    ballBody.setEnabled(true);
    ballBody.setTranslation({ x: clamp(aim, -1, 1) * AIM_RANGE * M, y: r + 0.002, z: 0.05 }, true);
    ballBody.setRotation({ x: 0, y: 0, z: 0, w: 1 }, true);
    ballBody.setLinvel({ x: vx, y: 0, z: vz }, true);
    // Already rolling (not skidding) as it leaves the hand: spin to match the speed.
    ballBody.setAngvel({ x: vz / r, y: 0, z: -vx / r }, true);
    ballState = {
      x: clamp(aim, -1, 1) * AIM_RANGE, y: BALL_RADIUS, z: 5, q: [0, 0, 0, 1],
      vx: vx / M, vz: vz / M, speed: vz / M, curve: clamp(curve, -1, 1),
      gutter: 0, // -1 or 1 once it has dropped into the left or right gutter
      hit: false, // has it touched a pin yet?
      gone: false, // dropped into the pit at the end of the lane (or stopped)
      still: 0,
    };
    lastClack.clear();
    return ballState;
  }

  // Moves everything on by dt (one game step) and copies the result into `ball` and `pins`.
  // Things worth a sound or a buzz are added to `events`.
  function step(ball, pins, dt, events) {
    const n = Math.max(1, Math.round(dt / world.timestep));
    for (let i = 0; i < n; i++) {
      if (ball && !ball.gone && !ball.gutter) hook(ball);
      world.step(queue);
      time += world.timestep;
      queue.drainContactForceEvents((e) => clack(e, events));
    }
    if (ball && ballState === ball) readBall(ball, dt, events);
    pins.forEach((p, i) => readPin(p, pinBodies[i], events));
  }

  // The curve builds as the ball grips the dry back end (and keeps driving it through the pins).
  function hook(ball) {
    const p = ballBody.translation(), v = ballBody.linvel();
    const grip = clamp((p.z / M - HOOK_START_Z) / (HOOK_FULL_Z - HOOK_START_Z), 0, 1);
    if (!grip || !ball.curve) return;
    const accel = ball.curve * HOOK * grip * (v.z / M / HOOK_REF_SPEED) * M; // m/s²
    ballBody.applyImpulse({ x: BALL_MASS * accel * world.timestep, y: 0, z: 0 }, true);
  }

  function readBall(ball, dt, events) {
    const p = ballBody.translation(), q = ballBody.rotation(), v = ballBody.linvel();
    ball.x = p.x / M; ball.y = p.y / M; ball.z = p.z / M;
    ball.q = [q.x, q.y, q.z, q.w];
    ball.vx = v.x / M; ball.vz = v.z / M;
    ball.speed = Math.hypot(v.x, v.y, v.z) / M;
    if (ball.gone) return;
    if (!ball.gutter && ball.z < DECK_Z && Math.abs(ball.x) > LANE_HALF + 1 && ball.y < BALL_RADIUS - 1) {
      ball.gutter = Math.sign(ball.x);
      events.push({ kind: "gutter", x: Math.round(ball.x) });
    }
    ball.still = ball.speed < 15 ? ball.still + dt : 0;
    if (ball.z > DECK_END_Z + BALL_RADIUS || ball.y < -PIT_DEPTH / 2 || ball.still > 0.6) {
      ball.gone = true;
      events.push({ kind: "pit" });
    }
  }

  function readPin(p, body, events) {
    if (p.state === "gone" || !body.isEnabled()) return;
    const t = body.translation(), q = body.rotation();
    p.x = t.x / M; p.y = t.y / M; p.z = t.z / M;
    p.q = [q.x, q.y, q.z, q.w];
    const up = uprightness(p.q);
    const onDeck = Math.abs(p.x) < LANE_HALF && p.z < DECK_END_Z && Math.abs(p.y) < 1.5;
    p.state = up > COS_STANDING && onDeck ? "up" : "down";
    const moved = Math.hypot(p.x - (p.sx ?? p.x), p.z - (p.sz ?? p.z));
    if (!p.hit && (up < COS_KNOCKED || moved > 6 || !onDeck)) {
      p.hit = true;
      const v = body.linvel();
      events.push({ kind: "pin", n: p.n, power: Math.round(Math.min(1, Math.hypot(v.x, v.y, v.z) / 6) * 100) / 100 });
    }
  }

  // A hard knock between two things: a sound (and the ball's first touch of a pin).
  function clack(e, events) {
    const a = tags.get(e.collider1()), b = tags.get(e.collider2());
    if (!a || !b) return;
    const [x, y] = a.kind <= b.kind ? [a, b] : [b, a];
    const key = `${x.kind}${x.n ?? ""}|${y.kind}${y.n ?? ""}`;
    if (time - (lastClack.get(key) ?? -1) < CLACK_GAP) return;
    lastClack.set(key, time);
    const power = clamp((e.maxForceMagnitude() - CLACK_FORCE) / (CLACK_FULL - CLACK_FORCE), 0, 1);
    if (ballState && !ballState.hit && (x.kind === "ball" || y.kind === "ball") && (x.kind === "pin" || y.kind === "pin")) {
      ballState.hit = true;
      events.push({ kind: "impact", power: Math.round(power * 100) / 100 });
    }
    events.push({ kind: "clack", a: x.kind, b: y.kind, power: Math.round(Math.max(0.05, power) * 100) / 100 });
  }

  // True once nothing on the deck is moving (sleeping pins are still by definition).
  function settled() {
    return pinBodies.every((b) => {
      if (!b.isEnabled() || b.isSleeping()) return true;
      const v = b.linvel(), w = b.angvel();
      return Math.hypot(v.x, v.y, v.z) / M < SETTLED_SPEED && Math.hypot(w.x, w.y, w.z) < 0.4;
    });
  }

  function endThrow() {
    ballBody.setEnabled(false);
    ballState = null;
  }

  return { setPins, launch, step, settled, endThrow, free: () => world.free(), world };
}
