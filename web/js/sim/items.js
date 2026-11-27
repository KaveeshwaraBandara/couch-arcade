// Power-ups: item boxes on the track, and what each item does.
//   shield  blocks the next hit (rocket or oil), for a while
//   oil     a slick dropped behind you; whoever drives over it spins out
//   rocket  a slow-turning homing rocket aimed at the car just ahead of you (dodge with a sharp turn)
//   magnet  pulls you toward the car ahead for a moment, with a little extra speed
import {
  ITEMS, ITEM_WEIGHTS, ITEM_PICKUP, ITEM_RESPAWN, SHIELD_TIME, OIL_LIFE, OIL_RADIUS, OIL_BEHIND, OIL_SAFE,
  SPIN_TIME, SPIN_SLOW, ROCKET_SPEED, ROCKET_TURN, ROCKET_LIFE, ROCKET_HIT, MAGNET_TIME, MAGNET_RANGE,
  MAGNET_PULL, CAR_R, WORLD_W, WORLD_H,
} from "./constants.js";
import { angleDiff } from "./driving.js";
import { standings } from "./laps.js";

// Fresh item state for a race on `track`.
export function createItems(track) {
  return {
    boxes: track.itemSpots.map((s) => ({ x: s.x, y: s.y, layer: track.layerAt(s.idx), respawn: 0 })),
    oils: [], // { x, y, layer, life, owner, safe }
    rockets: [], // { x, y, a, idx, layer, life, owner, target }
  };
}

// Picks an item for `car`, weighted by its race position.
export function rollItem(race, car, rand = race.rand ?? Math.random) {
  const order = standings(race);
  const pos = order.length > 1 ? order.indexOf(car) / (order.length - 1) : 0; // 0 = leader, 1 = last
  const weights = ITEMS.map((name) => {
    const [lead, mid, last] = ITEM_WEIGHTS[name];
    return pos < 0.5 ? lead + (mid - lead) * pos * 2 : mid + (last - mid) * (pos - 0.5) * 2;
  });
  let r = rand() * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < ITEMS.length; i++) if ((r -= weights[i]) < 0) return ITEMS[i];
  return ITEMS[0];
}

// The car just ahead of `car` in the race (the rocket's and magnet's target), or null.
function carAhead(race, car) {
  const order = standings(race).filter((c) => c.connected && !c.finished);
  const i = order.indexOf(car);
  return i > 0 ? order[i - 1] : null;
}

function useItem(race, car) {
  const item = car.item;
  car.item = null;
  const cos = Math.cos(car.a), sin = Math.sin(car.a);
  const items = race.items;
  if (item === "shield") {
    car.shield = SHIELD_TIME;
  } else if (item === "oil") {
    items.oils.push({ x: car.x - cos * OIL_BEHIND, y: car.y - sin * OIL_BEHIND, layer: car.layer, life: OIL_LIFE, owner: car.pid, safe: OIL_SAFE });
  } else if (item === "rocket") {
    const target = carAhead(race, car);
    items.rockets.push({ x: car.x + cos * 26, y: car.y + sin * 26, a: car.a, idx: car.idx, layer: car.layer, life: ROCKET_LIFE, owner: car.pid, target: target?.pid ?? null });
  } else if (item === "magnet") {
    const target = carAhead(race, car);
    car.magnet = MAGNET_TIME;
    car.magnetTarget = target && Math.hypot(target.x - car.x, target.y - car.y) < MAGNET_RANGE ? target.pid : null;
  }
  race.events.push({ pid: car.pid, kind: "itemUse", item });
}

// A car is hit by oil or a rocket: a shield soaks it up, otherwise the car spins out.
export function hitCar(race, car, by) {
  if (car.shield > 0) {
    car.shield = 0;
    race.events.push({ pid: car.pid, kind: "shieldBlock", by });
    return;
  }
  car.spin = SPIN_TIME;
  car.v *= SPIN_SLOW;
  car.drifting = false;
  car.magnet = 0;
  race.events.push({ pid: car.pid, kind: "spinOut", by });
}

// One physics step of everything item-related. Runs after the cars have moved.
export function updateItems(race, cars, dt) {
  const items = race.items;
  for (const car of cars) {
    car.shield = Math.max(0, (car.shield ?? 0) - dt);
    car.spin = Math.max(0, (car.spin ?? 0) - dt);
    car.magnet = Math.max(0, (car.magnet ?? 0) - dt);
    if (car.wantUse && car.item && !car.finished && !(car.spin > 0)) useItem(race, car);
    car.wantUse = false;
  }

  // Item boxes: drive through one with empty hands to get an item.
  for (const box of items.boxes) {
    if (box.respawn > 0) { box.respawn = Math.max(0, box.respawn - dt); continue; }
    for (const car of cars) {
      if (car.item || car.finished || car.layer !== box.layer) continue;
      if (Math.hypot(car.x - box.x, car.y - box.y) < ITEM_PICKUP) {
        car.item = rollItem(race, car);
        box.respawn = ITEM_RESPAWN;
        race.events.push({ pid: car.pid, kind: "itemPick", item: car.item, x: box.x, y: box.y });
        break;
      }
    }
  }

  // Oil slicks: the first car over one spins out, and the slick is used up.
  for (const oil of items.oils) {
    oil.life -= dt;
    oil.safe -= dt;
    for (const car of cars) {
      if (car.layer !== oil.layer || (car.pid === oil.owner && oil.safe > 0) || car.spin > 0) continue;
      if (Math.hypot(car.x - oil.x, car.y - oil.y) < OIL_RADIUS) {
        hitCar(race, car, "oil");
        oil.life = 0;
        break;
      }
    }
  }
  items.oils = items.oils.filter((o) => o.life > 0);

  // Rockets turn toward their target a little at a time, and hit the first car they touch.
  for (const r of items.rockets) {
    r.life -= dt;
    const target = r.target ? race.cars.get(r.target) : null;
    if (target && !target.finished) {
      const want = Math.atan2(target.y - r.y, target.x - r.x);
      const turn = Math.max(-ROCKET_TURN * dt, Math.min(ROCKET_TURN * dt, angleDiff(want, r.a)));
      r.a += turn;
    }
    r.x += Math.cos(r.a) * ROCKET_SPEED * dt;
    r.y += Math.sin(r.a) * ROCKET_SPEED * dt;
    const near = race.track.nearestIndex(r.x, r.y, r.idx);
    r.idx = near.idx;
    r.layer = race.track.layerAt(r.idx);
    if (r.x < -50 || r.y < -50 || r.x > WORLD_W + 50 || r.y > WORLD_H + 50) r.life = 0;
    for (const car of cars) {
      if (car.pid === r.owner && r.life > ROCKET_LIFE - 0.4) continue; // just launched: don't hit yourself
      if (car.layer !== r.layer) continue;
      if (Math.hypot(car.x - r.x, car.y - r.y) < ROCKET_HIT) {
        hitCar(race, car, "rocket");
        race.events.push({ pid: car.pid, kind: "rocketBoom", x: r.x, y: r.y });
        r.life = 0;
        break;
      }
    }
  }
  items.rockets = items.rockets.filter((r) => r.life > 0);
}

// A magnet pulls the car toward its target. Returns true while the magnet is working
// (the car also gets MAGNET_BONUS extra top speed then).
export function magnetPull(race, car, dt) {
  if (!(car.magnet > 0)) return false;
  const t = car.magnetTarget ? race.cars.get(car.magnetTarget) : null;
  if (!t) return true; // nobody close enough ahead: just the speed bonus
  const dx = t.x - car.x, dy = t.y - car.y, d = Math.hypot(dx, dy);
  if (d < CAR_R * 3) { car.magnet = 0; return false; } // caught up: let go
  car.x += (dx / d) * MAGNET_PULL * dt;
  car.y += (dy / d) * MAGNET_PULL * dt;
  return true;
}
