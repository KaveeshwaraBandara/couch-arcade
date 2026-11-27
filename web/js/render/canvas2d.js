// Draws the race with the Canvas 2D API (host and remote screens).
import { WORLD_W, WORLD_H, HALF_WIDTH, COLORS } from "../sim/index.js";

let trackCache = null;

function drawTrackLayer(track, scale) {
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
  track.points.forEach((p, i) => (i ? path.lineTo(p[0], p[1]) : path.moveTo(p[0], p[1])));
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
  const p = track.points[0];
  const [dx, dy] = track.dirAt(0);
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
  const { scale, ox, oy } = view;
  if (!trackCache || trackCache.scale !== scale || trackCache.track !== race.track) {
    trackCache = { scale, track: race.track, img: drawTrackLayer(race.track, scale) };
  }

  ctx.setTransform(1, 0, 0, 1, 0, 0);
  ctx.fillStyle = "#0e1a14";
  ctx.fillRect(0, 0, ctx.canvas.width, ctx.canvas.height);
  ctx.drawImage(trackCache.img, ox, oy);

  ctx.setTransform(scale, 0, 0, scale, ox, oy);
  for (const car of race.cars.values()) drawCar(ctx, car);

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
}

function drawCar(ctx, car) {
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
