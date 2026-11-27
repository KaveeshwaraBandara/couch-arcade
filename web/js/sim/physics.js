// The race simulation: cars, grid, countdown and the fixed-step physics. Runs on the host only.
import {
  WORLD_W, WORLD_H, COLORS, CAR_MODELS, MAX_SPEED, OFFROAD_SPEED, ACCEL, TURN_RATE,
  BOOST_SPEED, BOOST_TIME, BOOST_COOLDOWN, CAR_R, COUNTDOWN_SECONDS, FINISHED_SPEED, END_AFTER_WINNER,
  SLIDE_STEER, SLIDE_SPEED, BUMP_COOLDOWN, BUMP_MIN_PUSH,
} from "./constants.js";
import { DEFAULT_TRACK } from "./tracks/index.js";
import { updateProgress } from "./laps.js";

export function createRace(track = DEFAULT_TRACK) {
  return {
    track,
    phase: "lobby", // lobby | countdown | racing | results
    countdown: 0,
    time: 0,
    cars: new Map(), // pid -> car
    finishOrder: [],
    events: [], // things that happened this step (bumps, boosts, laps, finishes)
    votes: new Map(), // pid -> track id, for the next race
  };
}

export function addCar(race, pid, name) {
  if (race.cars.has(pid)) {
    const car = race.cars.get(pid);
    car.name = name;
    car.connected = true;
    return car;
  }
  const used = new Set([...race.cars.values()].map((c) => c.color));
  let color = 0;
  while (used.has(color) && color < COLORS.length - 1) color++;
  const car = {
    pid, name, color, model: color % CAR_MODELS, ready: false, connected: true, layer: 0,
    x: 0, y: 0, a: 0, v: 0,
    steer: 0, wantBoost: false,
    boostLeft: 0, cooldown: 0, sliding: false, offRoad: false, bumpCool: 0,
    idx: 0, lap: 0, progress: 0, finished: false, finishTime: 0,
  };
  race.cars.set(pid, car);
  if (race.phase === "racing") {
    // Joining mid-race: start from the grid without moving anyone else.
    placeCar(race, car, race.cars.size - 1);
  } else {
    placeOnGrid(race);
  }
  return car;
}

export function removeCar(race, pid) {
  const car = race.cars.get(pid);
  if (!car) return;
  if (race.phase === "lobby" || race.phase === "results") {
    race.cars.delete(pid);
    placeOnGrid(race);
  } else {
    car.connected = false; // keep the car mid-race so it can rejoin
    car.steer = 0;
  }
}

// Two columns behind the start line.
export function placeOnGrid(race) {
  [...race.cars.values()].forEach((car, i) => placeCar(race, car, i));
}

// Puts one car in grid slot `i`, ready to start a race.
function placeCar(race, car, i) {
  const { points, n, dirAt } = race.track;
  const row = Math.floor(i / 2), side = i % 2 ? 1 : -1;
  const idx = (n - 8 - row * 7 + n) % n;
  const [dx, dy] = dirAt(idx);
  const p = points[idx];
  car.x = p[0] + -dy * side * 26;
  car.y = p[1] + dx * side * 26;
  car.a = Math.atan2(dy, dx);
  car.v = 0;
  car.idx = idx;
  car.lap = 0;
  car.progress = idx - n; // just behind the line: lap 1 starts when they cross it
  car.finished = false;
  car.finishTime = 0;
  car.boostLeft = 0;
  car.cooldown = 0;
  car.sliding = false;
  car.offRoad = false;
  car.layer = race.track.layerAt(idx);
}

// Switches track (lobby only) and lines everyone up on the new grid.
export function setTrack(race, track) {
  if (race.phase !== "lobby" && race.phase !== "results") return false;
  race.track = track;
  placeOnGrid(race);
  return true;
}

export function startCountdown(race) {
  if (race.cars.size === 0) return false;
  for (const [pid, car] of race.cars) if (!car.connected) race.cars.delete(pid);
  placeOnGrid(race);
  race.phase = "countdown";
  race.countdown = COUNTDOWN_SECONDS;
  race.time = 0;
  race.finishOrder = [];
  return true;
}

export function backToLobby(race) {
  race.phase = "lobby";
  for (const car of race.cars.values()) car.ready = false;
  for (const [pid, car] of race.cars) if (!car.connected) race.cars.delete(pid);
  placeOnGrid(race);
}

// Advances the race by dt seconds. The host calls this 60 times a second.
export function step(race, dt) {
  race.events.length = 0;
  if (race.phase === "countdown") {
    race.countdown -= dt;
    if (race.countdown <= 0) { race.phase = "racing"; race.countdown = 0; }
    return;
  }
  if (race.phase !== "racing") return;
  race.time += dt;

  const cars = [...race.cars.values()];
  for (const car of cars) {
    moveCar(race, car, dt);
    updateProgress(race, car);
    car.layer = race.track.layerAt(car.idx); // up on the bridge, or underneath
  }
  bumpCars(race, cars);

  const live = cars.filter((c) => c.connected);
  if (live.length && live.every((c) => c.finished)) race.phase = "results";
  // Also end a while after the winner finishes.
  if (race.finishOrder.length && race.phase === "racing") {
    const winner = race.cars.get(race.finishOrder[0]);
    if (winner && race.time - winner.finishTime > END_AFTER_WINNER) race.phase = "results";
  }
}

function moveCar(race, car, dt) {
  car.cooldown = Math.max(0, car.cooldown - dt);
  car.boostLeft = Math.max(0, car.boostLeft - dt);
  car.bumpCool = Math.max(0, car.bumpCool - dt);
  if (car.wantBoost && car.cooldown === 0 && !car.finished) {
    car.boostLeft = BOOST_TIME;
    car.cooldown = BOOST_COOLDOWN;
    race.events.push({ pid: car.pid, kind: "boost" });
  }
  car.wantBoost = false;

  const near = race.track.nearestIndex(car.x, car.y, car.idx);
  const onRoad = near.dist < race.track.halfWidth;
  let top = onRoad ? MAX_SPEED : OFFROAD_SPEED;
  if (car.boostLeft > 0) top = Math.max(top, BOOST_SPEED * (onRoad ? 1 : 0.6));
  if (car.finished) top = FINISHED_SPEED;
  if (!car.connected) top = 0;

  // Throttle is automatic: the car speeds up towards its top speed.
  if (car.v < top) car.v = Math.min(top, car.v + ACCEL * dt * (car.boostLeft > 0 ? 2 : 1));
  else car.v = Math.max(top, car.v - ACCEL * 1.6 * dt);

  car.offRoad = !onRoad;
  car.sliding = onRoad && Math.abs(car.steer) > SLIDE_STEER && car.v > SLIDE_SPEED;

  const grip = 0.45 + 0.55 * Math.min(1, car.v / 200);
  car.a += car.steer * TURN_RATE * grip * dt;
  car.x += Math.cos(car.a) * car.v * dt;
  car.y += Math.sin(car.a) * car.v * dt;

  // Keep cars inside the world.
  car.x = Math.max(CAR_R, Math.min(WORLD_W - CAR_R, car.x));
  car.y = Math.max(CAR_R, Math.min(WORLD_H - CAR_R, car.y));
}

// Pushes overlapping cars apart.
function bumpCars(race, cars) {
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      if (a.layer !== b.layer) continue; // one is on the bridge, the other underneath
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < CAR_R * 2) {
        const push = (CAR_R * 2 - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        // How hard they hit: their speeds toward each other along the line between them.
        const closing = (Math.cos(a.a) * a.v - Math.cos(b.a) * b.v) * ux + (Math.sin(a.a) * a.v - Math.sin(b.a) * b.v) * uy;
        a.v *= 0.92; b.v *= 0.92;
        if (push > BUMP_MIN_PUSH && (a.bumpCool === 0 || b.bumpCool === 0)) {
          a.bumpCool = b.bumpCool = BUMP_COOLDOWN;
          race.events.push({
            pid: a.pid, other: b.pid, kind: "bump",
            x: (a.x + b.x) / 2, y: (a.y + b.y) / 2,
            power: Math.min(1, Math.max(0.2, Math.abs(closing) / 300)),
          });
        }
      }
    }
  }
}
