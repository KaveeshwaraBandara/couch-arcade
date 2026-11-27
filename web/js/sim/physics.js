// The race simulation: cars, grid, countdown and the fixed-step physics. Runs on the host only.
import {
  COLORS, CAR_MODELS, CAR_R, COUNTDOWN_SECONDS, END_AFTER_WINNER, BUMP_COOLDOWN, BUMP_MIN_PUSH, MAGNET_BONUS,
} from "./constants.js";
import { moveCar } from "./driving.js";
import { updateSlipstream } from "./slipstream.js";
import { createItems, updateItems, magnetPull } from "./items.js";
import { catchUpBonus } from "./catchup.js";
import { driveBots, removeBots } from "./ai.js";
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
    items: createItems(track), // item boxes, oil slicks and rockets on the track
    settings: { catchUp: "low" }, // chosen by the host in the lobby
  };
}

// kind: "phone" (a player on a phone), "keys" (keyboard player on the host), or "bot".
export function addCar(race, pid, name, kind = "phone") {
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
    pid, name, kind, color, model: color % CAR_MODELS, ready: false, connected: true, layer: 0, topScale: 1,
    x: 0, y: 0, a: 0, v: 0,
    steer: 0, boostPress: false, boostHeld: false, va: 0,
    boostLeft: 0, cooldown: 0, sliding: false, offRoad: false, bumpCool: 0, drifting: false, driftTime: 0,
    slipTime: 0, slipBonus: 0, item: null, wantUse: false, shield: 0, spin: 0, magnet: 0, magnetTarget: null,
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
  car.a = car.va = Math.atan2(dy, dx);
  car.v = 0;
  car.idx = idx;
  car.lap = 0;
  car.progress = idx - n; // just behind the line: lap 1 starts when they cross it
  car.finished = false;
  car.finishTime = 0;
  car.lapStart = null;
  car.bestLap = 0; // fastest full lap this race, in seconds (0 = none yet)
  car.lapTimes = []; // every timed lap this race
  car.boostLeft = 0;
  car.cooldown = 0;
  car.sliding = false;
  car.offRoad = false;
  car.drifting = false;
  car.driftTime = 0;
  car.slipTime = car.slipBonus = 0;
  car.item = null;
  car.shield = car.spin = car.magnet = 0;
  car.layer = race.track.layerAt(idx);
}

// Switches track (lobby only) and lines everyone up on the new grid.
export function setTrack(race, track) {
  if (race.phase !== "lobby" && race.phase !== "results") return false;
  race.track = track;
  race.items = createItems(track);
  placeOnGrid(race);
  return true;
}

export function startCountdown(race) {
  if (race.cars.size === 0) return false;
  for (const [pid, car] of race.cars) if (!car.connected) race.cars.delete(pid);
  placeOnGrid(race);
  race.phase = "countdown";
  race.items = createItems(race.track); // every box back, no oil or rockets left over
  race.countdown = COUNTDOWN_SECONDS;
  race.time = 0;
  race.finishOrder = [];
  return true;
}

export function backToLobby(race) {
  race.phase = "lobby";
  removeBots(race); // bots only join for races; the lobby shows the real players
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
  driveBots(race, dt);
  updateSlipstream(cars, dt);
  for (const car of cars) {
    const pulled = magnetPull(race, car, dt);
    moveCar(race, car, dt, car.slipBonus + (pulled ? MAGNET_BONUS : 0) + catchUpBonus(race, car));
    updateProgress(race, car);
    car.layer = race.track.layerAt(car.idx); // up on the bridge, or underneath
  }
  bumpCars(race, cars);
  updateItems(race, cars, dt);

  const live = cars.filter((c) => c.connected);
  if (live.length && live.every((c) => c.finished)) race.phase = "results";
  // Also end a while after the winner finishes.
  if (race.finishOrder.length && race.phase === "racing") {
    const winner = race.cars.get(race.finishOrder[0]);
    if (winner && race.time - winner.finishTime > END_AFTER_WINNER) race.phase = "results";
  }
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
        // Only a real knock costs speed: cars rubbing side by side (often bots on the same
        // racing line) would otherwise lose 8% every step and crawl along glued together.
        if (closing > 40) { a.v *= 0.92; b.v *= 0.92; }
        if ((push > BUMP_MIN_PUSH || closing > 80) && (a.bumpCool === 0 || b.bumpCool === 0)) {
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
