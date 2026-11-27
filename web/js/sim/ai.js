// AI drivers ("bots"). They follow a racing line with a bit of wobble, boost on straights,
// drift long corners (hard bots), steer back to the road and away from the world's edge, and
// use their items when it makes sense. Bots run inside step(), which only runs on the host.
import { BOT_SKILLS, BOT_NAMES, MAX_CARS, WORLD_W, WORLD_H, COLORS, DRIFT_MIN_SPEED } from "./constants.js";
import { angleDiff } from "./driving.js";
import { standings } from "./laps.js";

// ---------- The racing line ----------
// For each centerline sample: how far to sit toward the inside of the coming corner, as a
// signed distance along the road's right-hand normal. Worked out once per track.
const lines = new WeakMap();

function turnAt(track, i, span) {
  const [ax, ay] = track.dirAt(i - span + track.n);
  const [bx, by] = track.dirAt(i + span);
  return Math.atan2(ax * by - ay * bx, ax * bx + ay * by); // + = turning right
}

export function racingLine(track) {
  if (lines.has(track)) return lines.get(track);
  const n = track.n;
  const raw = new Float32Array(n);
  // Look a little ahead so the line starts moving inside before the corner (toward the apex).
  for (let i = 0; i < n; i++) raw[i] = Math.max(-1, Math.min(1, turnAt(track, i + 8, 10) * 1.4));
  const offsets = new Float32Array(n);
  const W = 14; // smooth it so the line flows instead of zig-zagging
  for (let i = 0; i < n; i++) {
    let s = 0;
    for (let k = -W; k <= W; k++) s += raw[(i + k + n) % n];
    offsets[i] = (s / (W * 2 + 1)) * track.halfWidth * 0.6;
  }
  const curve = new Float32Array(n);
  for (let i = 0; i < n; i++) curve[i] = turnAt(track, i, 12);
  const line = { offsets, curve };
  lines.set(track, line);
  return line;
}

function linePoint(track, line, i) {
  const k = ((i % track.n) + track.n) % track.n;
  const [dx, dy] = track.dirAt(k);
  const off = line.offsets[k];
  return [track.points[k][0] - dy * off, track.points[k][1] + dx * off];
}

// ---------- Filling the grid ----------
// Removes old bots and adds new ones until there are `grid` cars (0 = no bots).
export function fillGrid(race, addCar, grid, skill = "medium") {
  removeBots(race);
  const want = Math.min(MAX_CARS, grid) - race.cars.size;
  const used = new Set([...race.cars.values()].map((c) => c.name));
  const names = BOT_NAMES.filter((n) => !used.has(n));
  for (let i = 0; i < want && race.cars.size < COLORS.length; i++) {
    const car = addCar(race, `bot${i + 1}`, names[i % names.length], "bot");
    const rand = race.rand ?? Math.random; // tests give the race a seeded one, so runs repeat exactly
    car.bot = { skill: BOT_SKILLS[skill] ? skill : "medium", wander: rand() * 10, itemTimer: 0 };
    car.ready = true;
  }
}

export function removeBots(race) {
  for (const [pid, c] of race.cars) if (c.kind === "bot") race.cars.delete(pid);
}

// ---------- Driving ----------
export function driveBots(race, dt, rand = race.rand ?? Math.random) {
  if (race.phase !== "racing") return;
  for (const car of race.cars.values()) if (car.kind === "bot" && !car.finished) driveBot(race, car, dt, rand);
}

function driveBot(race, car, dt, rand) {
  const skill = BOT_SKILLS[car.bot.skill];
  const track = race.track;
  const line = racingLine(track);
  car.topScale = skill.speed;

  // Where to aim: a point on the racing line ahead (or back to the middle if off the road).
  const near = track.nearestIndex(car.x, car.y, car.idx);
  const ahead = Math.round(skill.lookahead * (0.6 + car.v / 600));
  let [tx, ty] = car.offRoad ? track.points[(near.idx + ahead) % track.n] : linePoint(track, line, near.idx + ahead);
  // Keep well away from the edge of the world.
  const m = 90;
  if (car.x < m || car.x > WORLD_W - m || car.y < m || car.y > WORLD_H - m) { tx = WORLD_W / 2; ty = WORLD_H / 2; }

  const want = angleDiff(Math.atan2(ty - car.y, tx - car.x), car.a);
  car.bot.wander += dt;
  const wobble = Math.sin(car.bot.wander * 1.7) * Math.sin(car.bot.wander * 0.6) * skill.wobble;
  const target = Math.max(-1, Math.min(1, want * 2.6 + wobble));
  car.steer += (target - car.steer) * (1 - Math.exp(-dt / skill.reaction)); // how quickly it reacts

  // BOOST: tap it on straights now and then; hard bots hold it through long corners to drift.
  const n = track.n;
  const bend = Math.abs(line.curve[(near.idx + 10) % n]);
  let coming = 0; // average bend over the next ~40 samples: a long corner, not a quick kink
  for (let k = 0; k <= 40; k += 4) coming += Math.abs(line.curve[(near.idx + k) % n]) / 11;
  const canDrift = skill.drifts && !car.offRoad && car.v > DRIFT_MIN_SPEED * 0.8;
  car.bot.driftRest = Math.max(0, (car.bot.driftRest ?? 0) - dt);
  if (car.drifting) {
    // Keep sliding while the corner lasts and the car isn't running wide; then let go for the boost.
    car.boostHeld = canDrift && Math.abs(line.curve[near.idx]) > 0.15 && near.dist < track.halfWidth * 0.85;
    if (!car.boostHeld) car.bot.driftRest = 0.8; // don't jump straight into another slide
  } else if (canDrift && car.bot.driftRest === 0 && coming > 0.35 && bend > 0.4) {
    // Flick the wheel past the drift threshold into the corner, like a player would.
    const into = Math.sign(line.curve[(near.idx + 10) % n]);
    car.steer = into * Math.max(Math.abs(car.steer), 0.8);
    car.boostHeld = true;
    car.boostPress = true;
  } else {
    car.boostHeld = false;
    if (car.cooldown === 0 && bend < 0.15 && !car.offRoad && rand() < skill.boostRate * dt) car.boostPress = true;
  }

  useItemsWisely(race, car, skill, dt, rand);
}

function useItemsWisely(race, car, skill, dt, rand) {
  if (!car.item) { car.bot.itemTimer = 0; return; }
  if (car.bot.itemTimer === 0) {
    const [lo, hi] = skill.itemDelay;
    car.bot.itemTimer = lo + rand() * (hi - lo); // "thinking" time before using anything
  }
  car.bot.itemTimer = Math.max(1e-6, car.bot.itemTimer - dt);
  if (car.bot.itemTimer > 1e-6) return;

  const others = [...race.cars.values()].filter((c) => c !== car && c.connected && !c.finished);
  const dist = (c) => Math.hypot(c.x - car.x, c.y - car.y);
  const cos = Math.cos(car.a), sin = Math.sin(car.a);
  const behind = (c) => (c.x - car.x) * cos + (c.y - car.y) * sin < 0;
  const order = standings(race);
  const ahead = order[order.indexOf(car) - 1];

  let go = false;
  if (car.item === "rocket") go = !!ahead && dist(ahead) < 700;
  else if (car.item === "magnet") go = !!ahead && dist(ahead) < 500;
  else if (car.item === "oil") go = others.some((c) => behind(c) && dist(c) < 220);
  else if (car.item === "shield") go = race.items.rockets.some((r) => r.target === car.pid && Math.hypot(r.x - car.x, r.y - car.y) < 260);
  // Don't hold on to anything forever.
  if (!go && car.bot.itemTimer <= 1e-6) car.bot.holding = (car.bot.holding ?? 0) + dt;
  if (go || car.bot.holding > 8) {
    car.wantUse = true;
    car.bot.holding = 0;
  }
}
