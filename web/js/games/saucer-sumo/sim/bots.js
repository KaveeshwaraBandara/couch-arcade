// Computer players. Each one picks a victim (someone close, better still someone near the edge),
// circles round to get between them and the middle of the arena, then charges and dashes so the
// hit pushes them outward. It keeps clear of the edge and of crumbling tiles, and braces when
// someone dashes at it. Skill changes how quickly it reacts, how well it aims and how brave it is.
// No DOM: runs on the host inside step().
import { SAUCER_RADIUS } from "../constants.js";
import { solidAt, stateAt, nearestSafe } from "./arena.js";

const SKILL = {
  // think: seconds between decisions; aim: radians of wobble; care: chance of watching the edge
  // until the next decision (easy bots sometimes don't, and drive off); edge: how far ahead they look.
  easy: { think: 0.45, aim: 0.5, dashChance: 0.35, braceChance: 0.15, care: 0.75, edge: 1.1, top: 0.75 },
  normal: { think: 0.25, aim: 0.22, dashChance: 0.7, braceChance: 0.45, care: 0.95, edge: 1.7, top: 0.9 },
  hard: { think: 0.12, aim: 0.08, dashChance: 0.95, braceChance: 0.8, care: 1, edge: 2.2, top: 1 },
};

export function createBrain(skill = "normal") {
  return { skill: SKILL[skill] ? skill : "normal", wait: 0, target: null, wobble: 0, careful: true, bracing: false, input: { x: 0, y: 0, dash: false, brace: false } };
}

// Decides this step's input for one bot. `rand` is the game's seeded random, so a round with
// bots plays out the same every time from the same seed (the tests rely on that).
export function think(brain, me, saucers, tiles, dt, rand) {
  const k = SKILL[brain.skill];
  const input = brain.input;
  input.dash = false;
  if (!me.alive || me.falling) { input.x = input.y = 0; input.brace = false; return input; }

  // Danger first: no floor a little way ahead, or the tile underneath is crumbling.
  const ahead = 0.35 + Math.hypot(me.vx, me.vz) * 0.12 * k.edge;
  const speed = Math.hypot(me.vx, me.vz) || 1;
  const probeX = me.x + (me.vx / speed) * ahead * (speed > 0.5 ? 1 : 0);
  const probeZ = me.z + (me.vz / speed) * ahead * (speed > 0.5 ? 1 : 0);
  const unsafe = !solidAt(tiles, probeX, probeZ) || stateAt(tiles, me.x, me.z) !== 0;
  if (unsafe && brain.careful) {
    const safe = nearestSafe(tiles, me.x, me.z);
    if (safe) steer(input, safe.x - me.x, safe.z - me.z, 1);
    input.brace = false;
    return input;
  }

  // A rethink every so often (slower bots react later).
  brain.wait -= dt;
  if (brain.wait <= 0) {
    brain.wait = k.think * (0.7 + rand() * 0.6);
    brain.target = pickTarget(me, saucers);
    brain.wobble = (rand() - 0.5) * 2 * k.aim;
    brain.careful = rand() < k.care;
    // Brace if someone is dashing straight at us and close.
    const threat = saucers.find((o) => o !== me && o.alive && !o.falling && o.dashT > 0 && comingAt(o, me));
    brain.bracing = !!threat && rand() < k.braceChance;
  }
  input.brace = !!brain.bracing && me.braceBar > 0.15;
  const t = brain.target;
  if (!t || !t.alive || t.falling) { steer(input, -me.x, -me.z, 0.5); return input; }

  // Where to stand: on the far side of the target from the middle of the arena, so a hit sends
  // it outward. Far away: head there. Lined up: charge.
  const tx = t.x - me.x, tz = t.z - me.z;
  const dist = Math.hypot(tx, tz) || 1;
  const outX = t.x, outZ = t.z;
  const outLen = Math.hypot(outX, outZ) || 1;
  const behindX = t.x - (outX / outLen) * 2, behindZ = t.z - (outZ / outLen) * 2;
  const lineUp = (tx / dist) * (outX / outLen) + (tz / dist) * (outZ / outLen); // 1 = perfectly behind
  if (lineUp > 0.55 || dist < SAUCER_RADIUS * 3) {
    const a = Math.atan2(tz, tx) + brain.wobble;
    steer(input, Math.cos(a), Math.sin(a), k.top);
    if (me.dashCd <= 0 && dist < 3.4 && lineUp > 0.7 && rand() < k.dashChance * dt * 6) input.dash = true;
  } else {
    steer(input, behindX - me.x, behindZ - me.z, k.top * 0.85);
  }
  return input;
}

// Whoever is worth chasing: close by, and best of all near the edge.
function pickTarget(me, saucers) {
  let best = null, bestScore = -Infinity;
  for (const o of saucers) {
    if (o === me || !o.alive || o.falling) continue;
    const d = Math.hypot(o.x - me.x, o.z - me.z);
    const edge = Math.hypot(o.x, o.z);
    const score = edge * 0.6 - d;
    if (score > bestScore) { bestScore = score; best = o; }
  }
  return best;
}

function comingAt(o, me) {
  const dx = me.x - o.x, dz = me.z - o.z;
  const d = Math.hypot(dx, dz);
  if (d > 3.5) return false;
  const v = Math.hypot(o.vx, o.vz) || 1;
  return (o.vx / v) * (dx / d) + (o.vz / v) * (dz / d) > 0.8;
}

// Sets the stick toward (dx, dz) in the world (z toward the camera, so the stick's y is -z).
function steer(input, dx, dz, amount) {
  const d = Math.hypot(dx, dz) || 1;
  input.x = (dx / d) * amount;
  input.y = (-dz / d) * amount;
}
