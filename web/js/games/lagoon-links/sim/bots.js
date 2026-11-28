// Computer golfers. Before each putt one tries a few hundred putts in its head (the same physics,
// with the spinners and crates where they'll be when it putts), keeps the few that leave it
// closest to the cup along the way round, and checks those still work if its hands shake a
// little. Then it lines up on screen and putts, a little off by how good it is.
// No DOM: runs on the host inside step(), a slice of the planning at a time.
import { simulatePutt } from "./ball.js";
import { aimHint, distanceToCup, clearLine } from "./course.js";
import { MAX_PUTT, ROLL_DECEL } from "../constants.js";

export const SKILL = {
  // think: seconds before putting (min, max); aim and power: how far off the putt can be.
  easy: { think: [1.8, 3.2], aim: 0.06, power: 0.16 },
  normal: { think: [1.3, 2.4], aim: 0.025, power: 0.08 },
  hard: { think: [1.0, 1.8], aim: 0.01, power: 0.035 },
};
const POWERS = [0.05, 0.09, 0.14, 0.2, 0.28, 0.38, 0.5, 0.64, 0.8, 1];
const SHORTLIST = 6; // best putts re-checked with shaky hands
const SHAKES = [[0.02, 0.06], [-0.02, -0.06], [0.02, -0.06], [-0.02, 0.06]]; // [radians, power fraction]

// The putts worth trying from (x, z): fanned round the way to the cup, a full circle for odd
// bank shots, and when the cup is in sight, fine steps straight at it at about the right speed.
export function candidates(hole, x, z) {
  const out = [];
  const hint = aimHint(hole, x, z);
  for (let k = -12; k <= 12; k++) for (const p of POWERS) out.push([hint + k * 0.0873, p]); // ±60° in 5° steps
  for (let k = 0; k < 16; k++) for (const p of POWERS) out.push([(k / 16) * Math.PI * 2, p]);
  if (clearLine(hole, x, z, hole.cup.x, hole.cup.z)) {
    const at = Math.atan2(hole.cup.x - x, -(hole.cup.z - z));
    const d = Math.hypot(hole.cup.x - x, hole.cup.z - z);
    for (let k = -4; k <= 4; k++) {
      for (const extra of [0.3, 0.6, 1.0, 1.6]) {
        // The power that rolls about this far past the cup on flat felt.
        const v = Math.sqrt(2 * ROLL_DECEL * (d + extra));
        out.push([at + k * 0.015, Math.min(1, (v / MAX_PUTT) ** 2)]);
      }
    }
  }
  return out;
}

// How good a putt's result is: lower is better.
export function judge(hole, result) {
  const b = result.ball;
  if (b.state === "cup") return -100 + result.time * 0.1;
  if (b.state === "water") return 40;
  const d = distanceToCup(hole, b.x, b.z);
  return d === Infinity ? 60 : d + (result.time > 20 ? 5 : 0);
}

// Plans one putt a slice at a time: call step() each game step until it returns true, then read
// `best` ({ angle, power, score }).
export class Planner {
  constructor(hole, x, z, t0) {
    this.hole = hole;
    this.x = x;
    this.z = z;
    this.t0 = t0;
    this.list = candidates(hole, x, z);
    this.i = 0;
    this.scored = [];
    this.checking = null;
    this.best = null;
  }

  // Tries up to `budget` putts. Returns true when the plan is ready.
  step(budget = 60) {
    const { hole, x, z, t0 } = this;
    while (budget > 0 && this.i < this.list.length) {
      const [angle, power] = this.list[this.i++];
      this.scored.push({ angle, power, score: judge(hole, simulatePutt(hole, x, z, angle, power, t0)) });
      budget--;
    }
    if (this.i < this.list.length) return false;
    if (!this.checking) {
      this.scored.sort((a, b) => a.score - b.score);
      this.checking = this.scored.slice(0, SHORTLIST).map((c) => ({ ...c, shaken: [] }));
      this.k = 0;
    }
    // Shaky hands: a putt that only works when it's perfect isn't a good plan.
    while (budget > 0 && this.k < this.checking.length * SHAKES.length) {
      const c = this.checking[Math.floor(this.k / SHAKES.length)];
      const [da, dp] = SHAKES[this.k % SHAKES.length];
      c.shaken.push(judge(hole, simulatePutt(hole, x, z, c.angle + da, Math.min(1, c.power * (1 + dp)), t0)));
      this.k++;
      budget--;
    }
    if (this.k < this.checking.length * SHAKES.length) return false;
    // Holing it counts as -10 here, so a sure two-putt can beat a lucky one-putt.
    const capped = (v) => Math.max(v, -10);
    for (const c of this.checking) {
      const avg = c.shaken.reduce((s, v) => s + capped(v), 0) / c.shaken.length;
      c.expected = capped(c.score) * 0.4 + avg * 0.6;
    }
    this.checking.sort((a, b) => a.expected - b.expected);
    this.best = this.checking[0];
    return true;
  }
}

// The whole plan at once (for the tests).
export function bestPutt(hole, x, z, t0 = 0) {
  const p = new Planner(hole, x, z, t0);
  while (!p.step(1e9));
  return p.best;
}

export function createBrain(skill = "normal") {
  return { skill: SKILL[skill] ? skill : "normal", planner: null, puttAt: 0, shot: null };
}

// One computer player's turn, called every game step while its ball is waiting. Returns the putt
// to make now ({ angle, power }) or null. Moves `player.aim` towards where it means to putt so the
// big screen shows it lining up.
export function think(brain, player, ball, hole, holeTime, dt, rand) {
  const k = SKILL[brain.skill];
  if (!brain.planner && !brain.shot) {
    brain.puttAt = holeTime + k.think[0] + rand() * (k.think[1] - k.think[0]);
    brain.planner = new Planner(hole, ball.x, ball.z, brain.puttAt);
    player.aim = aimHint(hole, ball.x, ball.z);
  }
  if (brain.planner) {
    if (brain.planner.step(12)) { // about 5 ms a step; a plan takes well under a second
      const best = brain.planner.best;
      brain.planner = null;
      const shake = (rand() * 2 - 1);
      brain.shot = {
        angle: best.angle + shake * k.aim * (best.power > 0.5 ? 1.3 : 1),
        power: Math.max(0.03, Math.min(1, best.power * (1 + (rand() * 2 - 1) * k.power))),
      };
    } else if (holeTime > brain.puttAt) {
      brain.puttAt = holeTime + 0.4; // still thinking: putt a little later (the plan's timing slips a bit)
    }
    return null;
  }
  // Swing the aim round to the plan, then putt.
  let d = brain.shot.angle - player.aim;
  d = Math.atan2(Math.sin(d), Math.cos(d));
  const turn = 2.2 * dt;
  player.aim += Math.max(-turn, Math.min(turn, d));
  if (Math.abs(d) < 0.002 && holeTime >= brain.puttAt) {
    const shot = brain.shot;
    brain.shot = null;
    player.aim = shot.angle;
    return shot;
  }
  return null;
}
