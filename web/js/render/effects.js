// Game feel ("juice"): tyre smoke, dust, skid marks, speed lines, bump sparks and confetti.
// Everything uses pools of reused sprites with hard caps, so busy moments can't slow the game down.
import { Container, Sprite, Texture } from "pixi.js";
import { COLORS } from "../sim/index.js";
import { CAR_LENGTH } from "./car-view.js";
import { driftLevel } from "../sim/driving.js";

// Drift spark colours as the charge builds: drifting, then mini-boost level 1, 2, 3 ready.
const DRIFT_COLORS = [0, 0xfff3b0, 0x4fc3ff, 0xff9f43, 0xff5df0];
// The host's cars know their drift time; remote screens get the charge from the snapshot.
const chargeOf = (car) => car.driftCharge ?? driftLevel(car);

const REAR = -CAR_LENGTH / 2 + 8; // rear axle, in car-local units (nose is +x)
const TRACK_HALF = 9; // half the distance between the rear wheels

// A fixed-size pool of sprites. spawn() reuses the oldest dead sprite, or does nothing when full.
class Pool {
  constructor(layer, max) {
    this.layer = layer;
    this.max = max;
    this.live = [];
    this.free = [];
  }

  spawn(texture, props) {
    if (this.live.length >= this.max) return null;
    const s = this.free.pop() ?? this.layer.addChild(new Sprite());
    s.texture = texture;
    s.anchor.set(props.anchorX ?? 0.5, props.anchorY ?? 0.5);
    s.visible = true;
    s.age = 0;
    Object.assign(s, { vx: 0, vy: 0, vr: 0, drag: 0, gravity: 0, s0: 1, s1: 1, a0: 1, a1: 0, sx: 1, sy: 1 }, props);
    s.tint = props.tint ?? 0xffffff;
    s.blendMode = props.blendMode ?? "normal";
    s.rotation = props.rotation ?? 0;
    s.position.set(props.x, props.y);
    this.live.push(s);
    this.apply(s, 0);
    return s;
  }

  apply(s, t) {
    const k = s.s0 + (s.s1 - s.s0) * t;
    s.scale.set(k * s.sx, k * s.sy);
    s.alpha = s.a0 + (s.a1 - s.a0) * t;
  }

  update(dt) {
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i];
      s.age += dt;
      if (s.age >= s.life) {
        s.visible = false;
        this.live[i] = this.live[this.live.length - 1];
        this.live.pop();
        this.free.push(s);
        continue;
      }
      const damp = Math.exp(-s.drag * dt);
      s.vx *= damp;
      s.vy = s.vy * damp + s.gravity * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
      s.rotation += s.vr * dt;
      this.apply(s, s.age / s.life);
    }
  }

  clear() {
    for (const s of this.live) { s.visible = false; this.free.push(s); }
    this.live.length = 0;
  }
}

export class Effects {
  // low: under the cars (skids, smoke). high: over the cars (sparks, speed lines). screen: confetti.
  constructor({ low, high, screen }, tex) {
    this.tex = tex;
    const skidLayer = new Container();
    const smokeLayer = new Container();
    low.addChild(skidLayer, smokeLayer);
    this.skids = new Pool(skidLayer, 900);
    this.smoke = new Pool(smokeLayer, 260);
    this.sparks = new Pool(high, 220);
    this.confetti = new Pool(screen, 180);
    this.pools = [this.skids, this.smoke, this.sparks, this.confetti];
    for (const p of this.pools) p.fullMax = p.max;
    this.perCar = new Map(); // pid -> { lastL, lastR, smokeT, lineT }
  }

  // Low graphics: a third of the particles (the ones already flying finish as usual).
  setLow(low) {
    for (const p of this.pools) p.max = low ? Math.round(p.fullMax / 3) : p.fullMax;
  }

  // Called every frame with the cars and anything that happened since the last frame.
  update(race, dt, events, view) {
    for (const car of race.cars.values()) this.carEffects(car, dt);
    for (const pid of this.perCar.keys()) if (!race.cars.has(pid)) this.perCar.delete(pid);
    for (const ev of events) {
      if (ev.kind === "bump") this.bumpSparks(ev);
      else if (ev.kind === "driftBoost") this.driftBurst(race.cars.get(ev.pid), ev.level);
      else if (ev.kind === "rocketBoom") this.explosion(ev.x, ev.y);
      else if (ev.kind === "itemPick") this.sparkle(ev.x, ev.y, 0x7ff5e6);
      else if (ev.kind === "shieldBlock") { const c = race.cars.get(ev.pid); if (c) this.sparkle(c.x, c.y, 0x5ef2e6); }
    }
    // Rockets leave a smoke trail; spinning cars see stars.
    for (const r of race.items?.rockets ?? []) {
      this.smoke.spawn(this.tex.smoke, {
        x: r.x - Math.cos(r.a) * 16, y: r.y - Math.sin(r.a) * 16, drag: 2, life: 0.5,
        s0: 0.08, s1: 0.22, a0: 0.6, a1: 0, tint: 0xd9d9d9, rotation: Math.random() * 6.28,
      });
    }
    for (const car of race.cars.values()) {
      if (car.spin > 0 && Math.random() < 0.5) {
        const ang = Math.random() * Math.PI * 2;
        this.sparks.spawn(this.tex.star, {
          x: car.x + Math.cos(ang) * 22, y: car.y + Math.sin(ang) * 22, vx: Math.cos(ang) * 40, vy: Math.sin(ang) * 40,
          life: 0.4, s0: 0.25, s1: 0.05, a0: 1, a1: 0, tint: 0xffe066, vr: 6,
        });
      }
    }
    this.skids.update(dt);
    this.smoke.update(dt);
    this.sparks.update(dt);
    this.confetti.update(dt);
    void view;
  }

  carEffects(car, dt) {
    let st = this.perCar.get(car.pid);
    if (!st) this.perCar.set(car.pid, (st = { lastL: null, lastR: null, smokeT: 0, lineT: 0 }));
    const cos = Math.cos(car.a), sin = Math.sin(car.a);
    const wheel = (side) => [car.x + cos * REAR - sin * TRACK_HALF * side, car.y + sin * REAR + cos * TRACK_HALF * side];
    const wl = wheel(-1), wr = wheel(1);

    // Skid marks: a dark line from where each rear wheel was to where it is now.
    if (car.sliding) {
      if (st.lastL) { this.skidSegment(st.lastL, wl); this.skidSegment(st.lastR, wr); }
      st.lastL = wl; st.lastR = wr;
    } else {
      st.lastL = st.lastR = null;
    }

    // Tyre smoke while sliding; grass and dirt kicked up when off the road.
    st.smokeT -= dt;
    if ((car.sliding || (car.offRoad && (car.v ?? 0) > 60)) && st.smokeT <= 0) {
      st.smokeT = car.sliding ? 0.035 : 0.07;
      for (const w of [wl, wr]) {
        this.smoke.spawn(this.tex.smoke, {
          x: w[0], y: w[1],
          vx: -cos * 30 + (Math.random() - 0.5) * 30, vy: -sin * 30 + (Math.random() - 0.5) * 30, drag: 1.5,
          life: car.sliding ? 0.9 : 0.6, s0: 0.14, s1: car.sliding ? 0.5 : 0.28,
          a0: car.sliding ? 0.7 : 0.55, a1: 0,
          tint: car.sliding ? 0xb9bfc4 : 0x8a6a3a, rotation: Math.random() * 6.28, vr: (Math.random() - 0.5) * 2,
        });
      }
    }

    // Drift sparks from the rear wheels, coloured by how charged the mini-boost is.
    const charge = chargeOf(car);
    st.sparkT = (st.sparkT ?? 0) - dt;
    if (charge > 0 && st.sparkT <= 0) {
      st.sparkT = 0.025;
      for (const w of [wl, wr]) {
        const ang = car.a + Math.PI + (Math.random() - 0.5) * 1.4;
        const speed = 90 + Math.random() * 120 + charge * 25;
        this.sparks.spawn(this.tex.glow, {
          x: w[0], y: w[1], vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, drag: 5,
          life: 0.22 + charge * 0.03, s0: 0.18 + charge * 0.04, s1: 0.03, a0: 1, a1: 0.3,
          tint: DRIFT_COLORS[charge],
        });
      }
    }

    // Slipstream: thin wind lines sliding past both sides of the car.
    st.windT = (st.windT ?? 0) - dt;
    if ((car.slipping ?? car.slipBonus > 0) && st.windT <= 0) {
      st.windT = 0.05;
      for (const side of [-1, 1]) {
        const off = side * (14 + Math.random() * 10), ahead = 20 + Math.random() * 20;
        this.sparks.spawn(this.tex.streak, {
          x: car.x + cos * ahead - sin * off, y: car.y + sin * ahead + cos * off,
          vx: -cos * 260, vy: -sin * 260, life: 0.3,
          rotation: car.a + Math.PI / 2, sx: 0.08, sy: 0.9, s0: 1, s1: 1, a0: 0.55, a1: 0, tint: 0xe8fbff,
        });
      }
    }

    // Boost: speed lines streaming back past the car.
    st.lineT -= dt;
    if (car.boostLeft > 0 && st.lineT <= 0) {
      st.lineT = 0.03;
      const side = (Math.random() - 0.5) * 50;
      const ahead = 10 + Math.random() * 30;
      this.sparks.spawn(this.tex.streak, {
        x: car.x + cos * ahead - sin * side, y: car.y + sin * ahead + cos * side,
        vx: -cos * 380, vy: -sin * 380, life: 0.28,
        rotation: car.a + Math.PI / 2, sx: 0.12, sy: 1.1, s0: 1, s1: 1, a0: 0.75, a1: 0,
      });
    }
  }

  skidSegment(a, b) {
    const dx = b[0] - a[0], dy = b[1] - a[1];
    const len = Math.hypot(dx, dy);
    if (len < 0.5 || len > 40) return;
    const s = this.skids.spawn(Texture.WHITE, {
      x: a[0], y: a[1], anchorX: 0, anchorY: 0.5, life: 7, rotation: Math.atan2(dy, dx),
      a0: 0.32, a1: 0, tint: 0x2b2f33,
    });
    if (s) { s.sx = (len + 1) / s.texture.width; s.sy = 4 / s.texture.height; this.skids.apply(s, 0); }
  }

  bumpSparks(ev) {
    const n = Math.round(6 + ev.power * 10);
    for (let i = 0; i < n; i++) {
      const ang = Math.random() * Math.PI * 2, speed = 120 + Math.random() * 260 * ev.power;
      this.sparks.spawn(this.tex.streak, {
        x: ev.x, y: ev.y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, drag: 4,
        life: 0.25 + Math.random() * 0.2, rotation: ang + Math.PI / 2,
        sx: 0.14, sy: 0.35, s0: 1, s1: 0.4, a0: 1, a1: 0, tint: Math.random() < 0.5 ? 0xffd34d : 0xffffff,
      });
    }
    this.sparks.spawn(this.tex.star, { x: ev.x, y: ev.y, life: 0.2, s0: 0.3, s1: 0.9 + ev.power, a0: 1, a1: 0, tint: 0xfff3b0 });
  }

  // A rocket hit: a puff of smoke, a flash and flying sparks.
  explosion(x, y) {
    this.sparks.spawn(this.tex.glow, { x, y, life: 0.25, s0: 0.6, s1: 2.2, a0: 1, a1: 0, tint: 0xffd34d });
    for (let i = 0; i < 12; i++) {
      const ang = Math.random() * Math.PI * 2, speed = 40 + Math.random() * 90;
      this.smoke.spawn(this.tex.smoke, {
        x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, drag: 2.5, life: 0.9,
        s0: 0.2, s1: 0.6, a0: 0.8, a1: 0, tint: 0x55585e, rotation: Math.random() * 6.28,
      });
    }
    this.bumpSparks({ x, y, power: 1 });
  }

  // A little burst of stars (picking up an item, a shield saving you).
  sparkle(x, y, tint) {
    for (let i = 0; i < 10; i++) {
      const ang = (i / 10) * Math.PI * 2, speed = 120;
      this.sparks.spawn(this.tex.star, {
        x, y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, drag: 3, life: 0.45,
        s0: 0.35, s1: 0.05, a0: 1, a1: 0, tint, vr: 4,
      });
    }
  }

  // Letting go of a charged drift: a ring of sparks in the charge colour.
  driftBurst(car, level) {
    if (!car) return;
    for (let i = 0; i < 14 + level * 6; i++) {
      const ang = Math.random() * Math.PI * 2, speed = 140 + Math.random() * 160;
      this.sparks.spawn(this.tex.glow, {
        x: car.x, y: car.y, vx: Math.cos(ang) * speed, vy: Math.sin(ang) * speed, drag: 4,
        life: 0.35, s0: 0.3, s1: 0.05, a0: 1, a1: 0, tint: DRIFT_COLORS[level + 1],
      });
    }
  }

  // A burst of confetti from the top of the screen (screen pixels).
  confettiBurst(width, height) {
    for (let i = 0; i < 160; i++) {
      this.confetti.spawn(Texture.WHITE, {
        x: Math.random() * width, y: -20 - Math.random() * height * 0.4,
        vx: (Math.random() - 0.5) * 160, vy: 80 + Math.random() * 160, gravity: 140, drag: 0.6,
        life: 3 + Math.random() * 1.5, rotation: Math.random() * 6.28, vr: (Math.random() - 0.5) * 10,
        sx: 8 / Texture.WHITE.width, sy: 14 / Texture.WHITE.height, s0: 1, s1: 1, a0: 1, a1: 0.6,
        tint: COLORS[Math.floor(Math.random() * COLORS.length)],
      });
    }
  }

  clear() {
    for (const p of [this.skids, this.smoke, this.sparks, this.confetti]) p.clear();
  }
}
