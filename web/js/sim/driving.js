// How one car moves each physics step: boost, drifting, speed and steering.
import {
  WORLD_W, WORLD_H, MAX_SPEED, OFFROAD_SPEED, ACCEL, TURN_RATE, BOOST_SPEED, BOOST_TIME, BOOST_COOLDOWN,
  CAR_R, FINISHED_SPEED, SLIDE_STEER, SLIDE_SPEED, DRIFT_STEER, DRIFT_MIN_SPEED, DRIFT_TURN, DRIFT_GRIP,
  DRIFT_SPEED_FACTOR, DRIFT_LEVELS, DRIFT_BOOST_TIME, SPIN_TIME, BRAKE_DECEL, COAST_DECEL, REVERSE_SPEED,
  WALL_MARGIN, WALL_SLOW, BUMP_COOLDOWN, WET_GRIP, WET_SPEED,
} from "./constants.js";

// Shortest signed difference between two angles (radians).
export function angleDiff(to, from) {
  let d = to - from;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return d;
}

// Drift charge: 0 = not drifting, 1 = drifting (not charged yet), 2/3/4 = mini-boost level 1/2/3 ready.
export function driftLevel(car) {
  if (!car.drifting) return 0;
  return 1 + DRIFT_LEVELS.filter((s) => car.driftTime >= s).length;
}

// The BOOST button. A tap fires a boost (if it's recharged). Holding it while steering hard at
// speed starts a drift instead; letting go after a second or more gives a mini-boost.
// The gamepad layout also has its own DRIFT button (driftHeld), which drifts without boosting.
function boostButton(race, car, onRoad) {
  const pressed = car.boostPress;
  car.boostPress = false;
  if (car.finished || car.spin > 0) { car.drifting = false; return; }
  const canDrift = onRoad && Math.abs(car.steer) > DRIFT_STEER && car.v > DRIFT_MIN_SPEED;
  const driftHeld = car.boostHeld || car.driftHeld;

  if (car.drifting) {
    if (!driftHeld || car.v < DRIFT_MIN_SPEED * 0.7) endDrift(race, car);
    if (pressed && car.driftHeld && !car.boostHeld) fireBoost(race, car); // BOOST tapped mid-drift
    return;
  }
  if (car.driftHeld && canDrift) {
    car.drifting = true;
    car.driftTime = 0;
    if (pressed) fireBoost(race, car);
    return;
  }
  if (pressed && !(canDrift && car.boostHeld)) {
    fireBoost(race, car);
    return;
  }
  if (car.boostHeld && canDrift) {
    car.drifting = true;
    car.driftTime = 0;
  }
}

function fireBoost(race, car) {
  if (car.cooldown !== 0) return;
  car.boostLeft = BOOST_TIME;
  car.cooldown = BOOST_COOLDOWN;
  race.events.push({ pid: car.pid, kind: "boost" });
}

function endDrift(race, car) {
  const level = driftLevel(car) - 1;
  car.drifting = false;
  car.driftTime = 0;
  if (level >= 1) {
    car.boostLeft = Math.max(car.boostLeft, DRIFT_BOOST_TIME[level - 1]);
    race.events.push({ pid: car.pid, kind: "driftBoost", level });
  }
}

export function moveCar(race, car, dt, topBonus = 0) {
  car.cooldown = Math.max(0, car.cooldown - dt);
  car.boostLeft = Math.max(0, car.boostLeft - dt);
  car.bumpCool = Math.max(0, car.bumpCool - dt);

  const near = race.track.nearestIndex(car.x, car.y, car.idx);
  const onRoad = near.dist < race.track.halfWidth;
  boostButton(race, car, onRoad);

  let top = onRoad ? MAX_SPEED * (1 + topBonus) * (car.topScale ?? 1) : OFFROAD_SPEED;
  if (car.drifting) top *= DRIFT_SPEED_FACTOR;
  const wet = race.settings?.weather === "rain";
  if (wet) top *= WET_SPEED;
  if (car.boostLeft > 0) top = Math.max(top, BOOST_SPEED * (onRoad ? 1 : 0.6));
  if (car.finished) top = FINISHED_SPEED;
  if (car.spin > 0) top = Math.min(top, FINISHED_SPEED); // spinning out: no grip, no throttle
  if (!car.connected) top = 0;

  // Pedals. With no throttle value (bots, keyboards, older phones) the throttle is automatic.
  // A boost always pulls at full power, so a boost never feels wasted.
  const auto = car.throttle == null;
  const gas = auto || car.boostLeft > 0 || car.finished ? 1 : Math.max(0, Math.min(1, car.throttle));
  const brake = auto || car.finished ? 0 : Math.max(0, Math.min(1, car.brake ?? 0));
  if (brake > 0 && car.v <= 5 && gas < 0.1 && car.connected) {
    car.v = Math.max(-REVERSE_SPEED, car.v - ACCEL * dt); // stopped: back up
  } else if (car.v < 0) {
    car.v = Math.min(0, car.v + BRAKE_DECEL * dt);
  } else if (brake > 0) {
    car.v = Math.max(0, car.v - BRAKE_DECEL * brake * dt);
  } else if (car.v < top * gas) {
    car.v = Math.min(top * gas, car.v + ACCEL * dt * (car.boostLeft > 0 ? 2 : 1) * (0.35 + 0.65 * gas));
  } else {
    car.v = Math.max(top * gas, car.v - (gas < 0.05 && car.v <= top ? COAST_DECEL : ACCEL * 1.6) * dt);
  }

  car.offRoad = !onRoad;
  car.sliding = car.drifting || (onRoad && Math.abs(car.steer) > SLIDE_STEER && car.v > SLIDE_SPEED);

  // Steering turns the car's nose (a). Normally the car goes where its nose points; while
  // drifting, its direction of travel (va) only slowly catches up, so it slides sideways.
  // Grip builds with speed; reversing steers the other way round, like a real car.
  const grip = (0.45 + 0.55 * Math.min(1, Math.abs(car.v) / 200)) * (car.v < 0 ? -0.6 : 1) * (wet ? WET_GRIP : 1);
  if (car.spin > 0) {
    // Spinning out: one full turn on the spot while still sliding the way it was going.
    car.a += ((Math.PI * 2) / SPIN_TIME) * dt;
  } else if (car.drifting) {
    car.driftTime += dt;
    car.a += car.steer * TURN_RATE * grip * DRIFT_TURN * dt;
    car.va += angleDiff(car.a, car.va) * (1 - Math.exp(-DRIFT_GRIP * dt));
  } else {
    car.a += car.steer * TURN_RATE * grip * dt;
    car.va += angleDiff(car.a, car.va) * (1 - Math.exp(-14 * dt)); // grip back quickly after a drift
  }
  car.x += Math.cos(car.va) * car.v * dt;
  car.y += Math.sin(car.va) * car.v * dt;
  hitWall(race, car);

  // Keep cars inside the world.
  car.x = Math.max(CAR_R, Math.min(WORLD_W - CAR_R, car.x));
  car.y = Math.max(CAR_R, Math.min(WORLD_H - CAR_R, car.y));
}

// Walls a little outside the road. Measured to the nearest part of the WHOLE track, so where two
// stretches of road run close together (or cross) there's no wall between them.
export function hitWall(race, car) {
  const t = race.track;
  const near = t.nearestIndex(car.x, car.y, car.idx);
  const limit = t.halfWidth + WALL_MARGIN;
  if (near.dist <= limit) return;
  const global = t.nearestIndex(car.x, car.y, -1);
  if (global.dist <= limit) return;
  const p = t.points[global.idx];
  const k = (global.dist - limit + 0.5) / global.dist;
  car.x += (p[0] - car.x) * k;
  car.y += (p[1] - car.y) * k;
  // Scrape along it: lose some speed, and turn to run along the wall.
  car.v *= WALL_SLOW ** Math.min(1, (global.dist - limit) / 6 + 0.2);
  const [dx, dy] = t.dirAt(global.idx);
  const along = Math.cos(car.va) * dx + Math.sin(car.va) * dy;
  const wallA = Math.atan2(dy * Math.sign(along || 1), dx * Math.sign(along || 1));
  car.va += angleDiff(wallA, car.va) * 0.5;
  if (car.bumpCool === 0 && car.v > 120) {
    car.bumpCool = BUMP_COOLDOWN;
    race.events.push({ pid: car.pid, kind: "wall", x: car.x, y: car.y, power: Math.min(1, car.v / 400) });
  }
}
