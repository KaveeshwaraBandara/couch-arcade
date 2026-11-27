// How one car moves each physics step: boost, drifting, speed and steering.
import {
  WORLD_W, WORLD_H, MAX_SPEED, OFFROAD_SPEED, ACCEL, TURN_RATE, BOOST_SPEED, BOOST_TIME, BOOST_COOLDOWN,
  CAR_R, FINISHED_SPEED, SLIDE_STEER, SLIDE_SPEED, DRIFT_STEER, DRIFT_MIN_SPEED, DRIFT_TURN, DRIFT_GRIP,
  DRIFT_SPEED_FACTOR, DRIFT_LEVELS, DRIFT_BOOST_TIME, SPIN_TIME,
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
function boostButton(race, car, onRoad) {
  const pressed = car.boostPress;
  car.boostPress = false;
  if (car.finished || car.spin > 0) { car.drifting = false; return; }
  const canDrift = onRoad && Math.abs(car.steer) > DRIFT_STEER && car.v > DRIFT_MIN_SPEED;

  if (car.drifting) {
    if (!car.boostHeld || car.v < DRIFT_MIN_SPEED * 0.7) endDrift(race, car);
    return;
  }
  if (pressed && !(canDrift && car.boostHeld)) {
    if (car.cooldown === 0) {
      car.boostLeft = BOOST_TIME;
      car.cooldown = BOOST_COOLDOWN;
      race.events.push({ pid: car.pid, kind: "boost" });
    }
    return;
  }
  if (car.boostHeld && canDrift) {
    car.drifting = true;
    car.driftTime = 0;
  }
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
  if (car.boostLeft > 0) top = Math.max(top, BOOST_SPEED * (onRoad ? 1 : 0.6));
  if (car.finished) top = FINISHED_SPEED;
  if (car.spin > 0) top = Math.min(top, FINISHED_SPEED); // spinning out: no grip, no throttle
  if (!car.connected) top = 0;

  // Throttle is automatic: the car speeds up towards its top speed.
  if (car.v < top) car.v = Math.min(top, car.v + ACCEL * dt * (car.boostLeft > 0 ? 2 : 1));
  else car.v = Math.max(top, car.v - ACCEL * 1.6 * dt);

  car.offRoad = !onRoad;
  car.sliding = car.drifting || (onRoad && Math.abs(car.steer) > SLIDE_STEER && car.v > SLIDE_SPEED);

  // Steering turns the car's nose (a). Normally the car goes where its nose points; while
  // drifting, its direction of travel (va) only slowly catches up, so it slides sideways.
  const grip = 0.45 + 0.55 * Math.min(1, car.v / 200);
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

  // Keep cars inside the world.
  car.x = Math.max(CAR_R, Math.min(WORLD_W - CAR_R, car.x));
  car.y = Math.max(CAR_R, Math.min(WORLD_H - CAR_R, car.y));
}
