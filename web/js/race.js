// Tilt Racers: track, physics (runs on the host only) and drawing (host and screens).

export const WORLD_W = 1600;
export const WORLD_H = 900;
export const LAPS = 3;
export const HALF_WIDTH = 62; // half the road width, in world units

export const COLORS = ["#ff5d5d", "#3fa7ff", "#ffd23f", "#3ddc84", "#c77dff", "#ff9f43", "#5ef2e6", "#ff7ac6"];

// ---------- Track ----------
// Control points of a closed loop, smoothed with Catmull-Rom into a centerline.
const CONTROL = [
  [260, 450], [300, 220], [560, 130], [800, 260], [1040, 140], [1330, 190],
  [1420, 420], [1300, 640], [1020, 600], [860, 760], [560, 780], [330, 680],
];

function catmull(points, samplesPerSeg) {
  const out = [];
  const n = points.length;
  for (let i = 0; i < n; i++) {
    const p0 = points[(i - 1 + n) % n], p1 = points[i], p2 = points[(i + 1) % n], p3 = points[(i + 2) % n];
    for (let s = 0; s < samplesPerSeg; s++) {
      const t = s / samplesPerSeg, t2 = t * t, t3 = t2 * t;
      const f = (a, b, c, d) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t2 + (-a + 3 * b - 3 * c + d) * t3);
      out.push([f(p0[0], p1[0], p2[0], p3[0]), f(p0[1], p1[1], p2[1], p3[1])]);
    }
  }
  return out;
}

export const TRACK = catmull(CONTROL, 30); // closed loop of points
const N = TRACK.length;

// Direction of the track at index i (unit vector)
function dirAt(i) {
  const a = TRACK[(i - 1 + N) % N], b = TRACK[(i + 1) % N];
  const dx = b[0] - a[0], dy = b[1] - a[1];
  const l = Math.hypot(dx, dy) || 1;
  return [dx / l, dy / l];
}

// Nearest centerline index, searching around a previous guess (fast) or everywhere.
function nearestIndex(x, y, guess = -1) {
  let best = 0, bestD = Infinity;
  const scan = (i) => {
    const p = TRACK[(i + N) % N];
    const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
    if (d < bestD) { bestD = d; best = (i + N) % N; }
  };
  if (guess < 0) for (let i = 0; i < N; i++) scan(i);
  else for (let k = -40; k <= 40; k++) scan(guess + k);
  return { idx: best, dist: Math.sqrt(bestD) };
}

// ---------- Simulation (host) ----------
const MAX_SPEED = 330;
const OFFROAD_SPEED = 140;
const ACCEL = 260;
const TURN_RATE = 2.8; // radians per second at full steer
const BOOST_SPEED = 520;
const BOOST_TIME = 1.2;
const BOOST_COOLDOWN = 4;
const CAR_R = 16;

export function createRace() {
  return {
    phase: "lobby", // lobby | countdown | racing | results
    countdown: 0,
    time: 0,
    cars: new Map(), // pid -> car
    finishOrder: [],
    events: [], // things to tell phones about (bumps, finishes)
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
    pid, name, color, connected: true,
    x: 0, y: 0, a: 0, v: 0,
    steer: 0, wantBoost: false,
    boostLeft: 0, cooldown: 0,
    idx: 0, lap: 0, progress: 0, finished: false, finishTime: 0,
  };
  race.cars.set(pid, car);
  placeOnGrid(race);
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

function placeOnGrid(race) {
  const cars = [...race.cars.values()];
  cars.forEach((car, i) => {
    const row = Math.floor(i / 2), side = i % 2 ? 1 : -1;
    const idx = (N - 8 - row * 7 + N) % N;
    const [dx, dy] = dirAt(idx);
    const p = TRACK[idx];
    car.x = p[0] + -dy * side * 26;
    car.y = p[1] + dx * side * 26;
    car.a = Math.atan2(dy, dx);
    car.v = 0;
    car.idx = idx;
    car.lap = 0;
    car.progress = idx - N; // just behind the line: lap 0 starts when they cross it
    car.finished = false;
    car.boostLeft = 0;
    car.cooldown = 0;
  });
}

export function startCountdown(race) {
  if (race.cars.size === 0) return false;
  for (const [pid, car] of race.cars) if (!car.connected) race.cars.delete(pid);
  placeOnGrid(race);
  race.phase = "countdown";
  race.countdown = 3.5;
  race.time = 0;
  race.finishOrder = [];
  return true;
}

export function backToLobby(race) {
  race.phase = "lobby";
  for (const [pid, car] of race.cars) if (!car.connected) race.cars.delete(pid);
  placeOnGrid(race);
}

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
    car.cooldown = Math.max(0, car.cooldown - dt);
    car.boostLeft = Math.max(0, car.boostLeft - dt);
    if (car.wantBoost && car.cooldown === 0 && !car.finished) {
      car.boostLeft = BOOST_TIME;
      car.cooldown = BOOST_COOLDOWN;
      race.events.push({ pid: car.pid, kind: "boost" });
    }
    car.wantBoost = false;

    const near = nearestIndex(car.x, car.y, car.idx);
    const onRoad = near.dist < HALF_WIDTH;
    let top = onRoad ? MAX_SPEED : OFFROAD_SPEED;
    if (car.boostLeft > 0) top = Math.max(top, BOOST_SPEED * (onRoad ? 1 : 0.6));
    if (car.finished) top = 120;
    if (!car.connected) top = 0;

    // Throttle is automatic: the car speeds up towards its top speed.
    if (car.v < top) car.v = Math.min(top, car.v + ACCEL * dt * (car.boostLeft > 0 ? 2 : 1));
    else car.v = Math.max(top, car.v - ACCEL * 1.6 * dt);

    const grip = 0.45 + 0.55 * Math.min(1, car.v / 200);
    car.a += car.steer * TURN_RATE * grip * dt;
    car.x += Math.cos(car.a) * car.v * dt;
    car.y += Math.sin(car.a) * car.v * dt;

    // Keep cars inside the world.
    car.x = Math.max(CAR_R, Math.min(WORLD_W - CAR_R, car.x));
    car.y = Math.max(CAR_R, Math.min(WORLD_H - CAR_R, car.y));

    // Lap counting from how far along the centerline the car is.
    const n2 = nearestIndex(car.x, car.y, car.idx);
    let delta = n2.idx - car.idx;
    if (delta > N / 2) delta -= N;
    if (delta < -N / 2) delta += N;
    car.idx = n2.idx;
    car.progress += delta;
    const lap = Math.floor(car.progress / N) + 1; // 1 after crossing the line once
    if (lap > car.lap && car.progress >= 0) {
      car.lap = lap;
      if (car.lap > LAPS && !car.finished) {
        car.finished = true;
        car.finishTime = race.time;
        race.finishOrder.push(car.pid);
        race.events.push({ pid: car.pid, kind: "finish", place: race.finishOrder.length });
      } else if (car.lap > 1) {
        race.events.push({ pid: car.pid, kind: "lap", lap: car.lap });
      }
    }
  }

  // Bumping: push overlapping cars apart.
  for (let i = 0; i < cars.length; i++) {
    for (let j = i + 1; j < cars.length; j++) {
      const a = cars[i], b = cars[j];
      const dx = b.x - a.x, dy = b.y - a.y;
      const d = Math.hypot(dx, dy);
      if (d > 0 && d < CAR_R * 2) {
        const push = (CAR_R * 2 - d) / 2;
        const ux = dx / d, uy = dy / d;
        a.x -= ux * push; a.y -= uy * push;
        b.x += ux * push; b.y += uy * push;
        a.v *= 0.92; b.v *= 0.92;
        if (push > 3) {
          race.events.push({ pid: a.pid, kind: "bump" });
          race.events.push({ pid: b.pid, kind: "bump" });
        }
      }
    }
  }

  const live = cars.filter((c) => c.connected);
  if (live.length && live.every((c) => c.finished)) race.phase = "results";
  // Also end 20 seconds after the winner finishes.
  if (race.finishOrder.length && race.phase === "racing") {
    const winner = race.cars.get(race.finishOrder[0]);
    if (winner && race.time - winner.finishTime > 20) race.phase = "results";
  }
}

export function standings(race) {
  return [...race.cars.values()].sort((a, b) => {
    if (a.finished && b.finished) return a.finishTime - b.finishTime;
    if (a.finished !== b.finished) return a.finished ? -1 : 1;
    return b.progress - a.progress;
  });
}

// Small snapshot sent to remote screens (~15 times a second).
export function snapshot(race) {
  const order = standings(race).map((c) => c.pid);
  return {
    t: "state",
    ph: race.phase,
    cd: Math.ceil(race.countdown),
    tm: Math.round(race.time * 10) / 10,
    cars: [...race.cars.values()].map((c) => [
      c.pid, c.name, c.color, Math.round(c.x), Math.round(c.y), Math.round(c.a * 100) / 100,
      Math.max(0, c.lap), c.finished ? 1 : 0, c.boostLeft > 0 ? 1 : 0, c.connected ? 1 : 0,
      order.indexOf(c.pid) + 1, Math.round(c.finishTime * 10) / 10,
    ]),
  };
}

// Turns a snapshot back into a drawable race.
export function fromSnapshot(s) {
  const race = createRace();
  race.phase = s.ph;
  race.countdown = s.cd;
  race.time = s.tm;
  for (const c of s.cars) {
    race.cars.set(c[0], {
      pid: c[0], name: c[1], color: c[2], x: c[3], y: c[4], a: c[5], lap: c[6],
      finished: !!c[7], boostLeft: c[8] ? 1 : 0, connected: !!c[9], place: c[10], finishTime: c[11],
      progress: -c[10],
    });
  }
  return race;
}

// ---------- Drawing ----------
let trackCache = null;

function drawTrackLayer(scale) {
  const c = document.createElement("canvas");
  c.width = Math.round(WORLD_W * scale);
  c.height = Math.round(WORLD_H * scale);
  const g = c.getContext("2d");
  g.scale(scale, scale);

  // Grass with soft stripes
  g.fillStyle = "#1f5c3a";
  g.fillRect(0, 0, WORLD_W, WORLD_H);
  g.fillStyle = "#226340";
  for (let x = 0; x < WORLD_W; x += 80) g.fillRect(x, 0, 40, WORLD_H);

  const path = new Path2D();
  TRACK.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])));
  path.closePath();

  g.lineJoin = "round";
  g.lineCap = "round";
  // Kerbs
  g.strokeStyle = "#f4f4f4";
  g.lineWidth = HALF_WIDTH * 2 + 14;
  g.stroke(path);
  g.setLineDash([22, 22]);
  g.strokeStyle = "#e23b3b";
  g.stroke(path);
  g.setLineDash([]);
  // Asphalt
  g.strokeStyle = "#3a3f47";
  g.lineWidth = HALF_WIDTH * 2;
  g.stroke(path);
  // Center line
  g.setLineDash([18, 26]);
  g.strokeStyle = "rgba(255,255,255,0.35)";
  g.lineWidth = 3;
  g.stroke(path);
  g.setLineDash([]);

  // Start / finish checkers at index 0
  const p = TRACK[0];
  const [dx, dy] = dirAt(0);
  g.save();
  g.translate(p[0], p[1]);
  g.rotate(Math.atan2(dy, dx));
  const sq = 12;
  for (let r = 0; r < 2; r++) {
    for (let k = -HALF_WIDTH; k < HALF_WIDTH; k += sq) {
      g.fillStyle = ((k / sq + r) & 1) ? "#111" : "#fff";
      g.fillRect(r * sq - sq, k, sq, sq);
    }
  }
  g.restore();
  return c;
}

export function fitWorld(canvas) {
  const dpr = Math.min(2, window.devicePixelRatio || 1);
  const w = canvas.clientWidth, h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  const scale = Math.min(canvas.width / WORLD_W, canvas.height / WORLD_H);
  return { scale, ox: (canvas.width - WORLD_W * scale) / 2, oy: (canvas.height - WORLD_H * scale) / 2, dpr };
}

export function draw(ctx, view, race) {
  const { scale, ox, oy, dpr } = view;
  if (!trackCache || trackCache.scale !== scale) trackCache = { scale, img: drawTrackLayer(scale) };

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0e1a14";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(trackCache.img, ox, oy);

  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  for (const car of race.cars.values()) drawCar(ctx, car, race);

  // Countdown
  if (race.phase === "countdown") {
    const n = Math.ceil(race.countdown);
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.fillStyle = "rgba(0,0,0,0.35)";
    ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    ctx.fillStyle = "#fff";
    ctx.font = `800 ${Math.round(220 * scale)}px "Bricolage Grotesque", system-ui, sans-serif`;
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillText(n > 3 ? "3" : n > 0 ? String(n) : "GO!", ctx.canvas.width / 2, ctx.canvas.height / 2);
  }
  void dpr;
}

function drawCar(ctx, car, race) {
  const col = COLORS[car.color % COLORS.length];
  ctx.save();
  ctx.translate(car.x, car.y);
  ctx.globalAlpha = car.connected === false ? 0.35 : 1;

  ctx.save();
  ctx.rotate(car.a);
  if (car.boostLeft > 0) {
    ctx.fillStyle = "rgba(255,190,60,0.85)";
    ctx.beginPath();
    ctx.moveTo(-18, -7); ctx.lineTo(-38 - Math.random() * 12, 0); ctx.lineTo(-18, 7);
    ctx.fill();
  }
  ctx.fillStyle = "rgba(0,0,0,0.35)";
  roundRect(ctx, -17, -9, 36, 22, 6); ctx.fill();
  ctx.fillStyle = col;
  roundRect(ctx, -19, -11, 38, 22, 6); ctx.fill();
  ctx.fillStyle = "rgba(20,30,40,0.8)";
  roundRect(ctx, 2, -8, 10, 16, 3); ctx.fill();
  ctx.fillStyle = "#111";
  ctx.fillRect(-14, -14, 9, 4); ctx.fillRect(-14, 10, 9, 4);
  ctx.fillRect(8, -14, 9, 4); ctx.fillRect(8, 10, 9, 4);
  ctx.restore();

  ctx.font = `700 16px "Atkinson Hyperlegible", system-ui, sans-serif`;
  ctx.textAlign = "center";
  ctx.lineWidth = 4;
  ctx.strokeStyle = "rgba(0,0,0,0.6)";
  ctx.fillStyle = "#fff";
  const label = car.finished ? `${car.name} ✓` : car.name;
  ctx.strokeText(label, 0, -22);
  ctx.fillText(label, 0, -22);
  ctx.restore();
  void race;
}

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

export function formatTime(t) {
  const m = Math.floor(t / 60), s = (t % 60).toFixed(1);
  return m ? `${m}:${s.padStart(4, "0")}` : `${s}s`;
}
