// Strike Night's juice: a flash where each pin is hit, confetti and a shake for a strike.
// Fixed-size pools of reused sprites, so a big moment can't slow the game down.
import { Sprite } from "pixi.js";
import { COLORS } from "../../../sim/constants.js";

const MAX_FLASHES = 16;
const MAX_CONFETTI = 90;
const NEON = [0xff3fa4, 0x3ff0ff, 0xffc94a, 0xffffff];

export class BowlingEffects {
  // layers: { world } flashes placed on the lane, { screen } confetti in screen pixels
  constructor(layers, tex) {
    this.flashes = pool(layers.world, MAX_FLASHES, tex.glow, "add");
    this.confetti = pool(layers.screen, MAX_CONFETTI, tex.glow, "normal");
    this.trauma = 0; // screen shake, 0…1
  }

  // Low graphics: a third of the particles.
  setLow(low) {
    this.flashes.max = low ? Math.round(MAX_FLASHES / 3) : MAX_FLASHES;
    this.confetti.max = low ? Math.round(MAX_CONFETTI / 3) : MAX_CONFETTI;
  }

  // Returns how far to shake the picture this frame ([dx, dy] pixels).
  update(game, events, project, dt, w, h, shakeOn) {
    for (const ev of events) {
      if (ev.kind === "pin") {
        const p = game.pins[ev.n - 1];
        if (p) spawn(this.flashes, { lx: p.x, lz: p.z, life: 0.35, size: 26 + ev.power * 40, tint: NEON[ev.n % NEON.length] });
        this.trauma = Math.min(1, this.trauma + 0.05 + ev.power * 0.1);
      } else if (ev.kind === "result" && ev.mark === "X") {
        this.burst(w, h);
        this.trauma = Math.min(1, this.trauma + 0.5);
      } else if (ev.kind === "result" && ev.mark === "/") {
        this.burst(w, h, 40);
      }
    }
    for (const f of this.flashes.live) {
      f.age += dt;
      const [x, y, s] = project(f.lx, 18, f.lz); // lane position (f.x is the sprite's screen x)
      f.position.set(x, y);
      f.scale.set((s * f.size) / 64);
      f.alpha = Math.max(0, 1 - f.age / f.life);
    }
    for (const c of this.confetti.live) {
      c.age += dt;
      c.vy += 900 * dt;
      c.vx *= 1 - dt * 1.5;
      c.x += c.vx * dt;
      c.y += c.vy * dt;
      c.rotation += c.vr * dt;
      c.alpha = Math.max(0, 1 - c.age / c.life);
    }
    retire(this.flashes);
    retire(this.confetti);
    this.trauma = Math.max(0, this.trauma - dt * 2);
    if (!shakeOn || this.trauma <= 0) return [0, 0];
    const amp = 12 * this.trauma * this.trauma;
    return [(Math.random() * 2 - 1) * amp, (Math.random() * 2 - 1) * amp];
  }

  burst(w, h, count = MAX_CONFETTI) {
    for (let i = 0; i < count; i++) {
      const fromLeft = i % 2 === 0;
      const c = spawn(this.confetti, {
        life: 1.6 + Math.random(), tint: parseInt(COLORS[i % COLORS.length].slice(1), 16),
        vx: (fromLeft ? 1 : -1) * (250 + Math.random() * 500), vy: -500 - Math.random() * 600, vr: (Math.random() - 0.5) * 14,
      });
      if (!c) break;
      c.position.set(fromLeft ? w * 0.08 : w * 0.92, h * 0.85);
      c.scale.set(0.12 + Math.random() * 0.12, 0.06 + Math.random() * 0.05);
    }
  }

  clear() {
    for (const p of [this.flashes, this.confetti]) for (const s of p.live) s.age = s.life;
    retire(this.flashes);
    retire(this.confetti);
  }
}

function pool(layer, max, texture, blendMode) {
  return { layer, max, texture, blendMode, live: [], free: [] };
}

function spawn(p, props) {
  if (p.live.length >= p.max) return null;
  const s = p.free.pop() ?? p.layer.addChild(new Sprite(p.texture));
  s.anchor.set(0.5);
  s.blendMode = p.blendMode;
  s.visible = true;
  s.alpha = 1;
  s.rotation = 0;
  Object.assign(s, { age: 0, vx: 0, vy: 0, vr: 0 }, props);
  p.live.push(s);
  return s;
}

function retire(p) {
  for (let i = p.live.length - 1; i >= 0; i--) {
    const s = p.live[i];
    if (s.age < s.life) continue;
    s.visible = false;
    p.live.splice(i, 1);
    p.free.push(s);
  }
}
