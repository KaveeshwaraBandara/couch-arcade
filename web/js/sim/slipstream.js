// Slipstream: driving close behind another car (in its wake) gives a little extra top speed,
// which keeps races close and makes overtakes possible.
import { SLIP_RANGE, SLIP_WIDTH, SLIP_ANGLE, SLIP_DELAY, SLIP_RAMP, SLIP_BONUS, CAR_R } from "./constants.js";
import { angleDiff } from "./driving.js";

// Is `car` in the wake of any other car right now?
export function inSlipstream(car, cars) {
  const cos = Math.cos(car.a), sin = Math.sin(car.a);
  for (const o of cars) {
    if (o === car || o.layer !== car.layer || o.v < 100) continue;
    const dx = o.x - car.x, dy = o.y - car.y;
    const ahead = dx * cos + dy * sin; // distance along our heading to the other car
    const side = Math.abs(-dx * sin + dy * cos); // distance off our line
    if (ahead > CAR_R && ahead < SLIP_RANGE && side < SLIP_WIDTH && Math.abs(angleDiff(o.a, car.a)) < SLIP_ANGLE) {
      return true;
    }
  }
  return false;
}

// Builds up time in the slipstream and turns it into a top-speed bonus (0 … SLIP_BONUS).
// Leaving the wake lets the bonus fade over a moment, so you can still pull out and pass.
export function updateSlipstream(cars, dt) {
  for (const car of cars) {
    car.slipTime = inSlipstream(car, cars) ? (car.slipTime ?? 0) + dt : Math.max(0, (car.slipTime ?? 0) - dt * 3);
    const t = car.slipTime - SLIP_DELAY;
    car.slipBonus = t > 0 ? Math.min(1, t / SLIP_RAMP) * SLIP_BONUS : 0;
  }
}
