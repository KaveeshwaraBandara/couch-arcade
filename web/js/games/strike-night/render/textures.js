// Strike Night's art, all drawn in code on a 2D canvas (so there's nothing to license):
// a pin, a ball in each player colour, a soft shadow and a glow. Made once and reused.
import { Texture } from "pixi.js";

export const PIN_TEX_SCALE = 6; // texture pixels per centimetre of pin
export const BALL_TEX_SCALE = 6;

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

// A pin 12 cm wide and 38 cm tall, standing on the bottom edge of the texture.
function pinTexture() {
  const s = PIN_TEX_SCALE;
  const [c, g] = canvas(12 * s + 8, 38 * s + 4);
  const cx = c.width / 2, base = c.height - 2;
  // Half of the pin's outline, bottom to top: [half-width cm, height cm].
  const profile = [[3.0, 0], [5.4, 6], [6.0, 11], [5.3, 17], [3.2, 23], [2.3, 26], [2.6, 30], [3.2, 34], [2.6, 37], [0, 38]];
  const path = new Path2D();
  path.moveTo(cx - profile[0][0] * s, base);
  for (const [w, y] of profile) path.lineTo(cx - w * s, base - y * s);
  for (let i = profile.length - 1; i >= 0; i--) path.lineTo(cx + profile[i][0] * s, base - profile[i][1] * s);
  path.closePath();
  // Glossy white body, lit from the left.
  const body = g.createLinearGradient(cx - 6 * s, 0, cx + 6 * s, 0);
  body.addColorStop(0, "#c9cbe8");
  body.addColorStop(0.3, "#ffffff");
  body.addColorStop(0.75, "#e6e8ff");
  body.addColorStop(1, "#9fa3d6");
  g.fillStyle = body;
  g.fill(path);
  // Two red stripes round the neck.
  g.save();
  g.clip(path);
  g.fillStyle = "#e0245e";
  g.fillRect(0, base - 26.6 * s, c.width, 1.1 * s);
  g.fillRect(0, base - 24.6 * s, c.width, 1.1 * s);
  g.restore();
  g.strokeStyle = "rgba(40, 30, 90, 0.55)";
  g.lineWidth = 2;
  g.stroke(path);
  return Texture.from(c);
}

// A ball in one colour, with a shine and three finger holes (they show it spinning).
function ballTexture(color) {
  const s = BALL_TEX_SCALE;
  const r = 11 * s;
  const [c, g] = canvas(r * 2 + 4, r * 2 + 4);
  const cx = r + 2, cy = r + 2;
  const fill = g.createRadialGradient(cx - r * 0.35, cy - r * 0.4, r * 0.1, cx, cy, r);
  fill.addColorStop(0, "#ffffff");
  fill.addColorStop(0.25, color);
  fill.addColorStop(1, shade(color, 0.35));
  g.fillStyle = fill;
  g.beginPath();
  g.arc(cx, cy, r, 0, Math.PI * 2);
  g.fill();
  g.fillStyle = "rgba(10, 6, 30, 0.75)";
  for (const [dx, dy, rr] of [[-0.18, -0.12, 0.11], [0.14, -0.2, 0.11], [0.02, 0.22, 0.14]]) {
    g.beginPath();
    g.arc(cx + dx * r, cy + dy * r, rr * r, 0, Math.PI * 2);
    g.fill();
  }
  return Texture.from(c);
}

// A soft dark ellipse for under the ball and pins.
function shadowTexture() {
  const [c, g] = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(0,0,0,0.55)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return Texture.from(c);
}

// A soft white glow, tinted for neon flashes and pin hits.
function glowTexture() {
  const [c, g] = canvas(64, 64);
  const grad = g.createRadialGradient(32, 32, 0, 32, 32, 32);
  grad.addColorStop(0, "rgba(255,255,255,1)");
  grad.addColorStop(0.3, "rgba(255,255,255,0.5)");
  grad.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 64, 64);
  return Texture.from(c);
}

// A darker version of a #rrggbb colour (k = 0 black … 1 unchanged).
function shade(hex, k) {
  const n = parseInt(hex.slice(1), 16);
  const ch = (v) => Math.round(v * k).toString(16).padStart(2, "0");
  return `#${ch(n >> 16)}${ch((n >> 8) & 255)}${ch(n & 255)}`;
}

export function makeTextures() {
  const balls = new Map();
  return {
    pin: pinTexture(),
    shadow: shadowTexture(),
    glow: glowTexture(),
    ball(color) {
      if (!balls.has(color)) balls.set(color, ballTexture(color));
      return balls.get(color);
    },
  };
}
