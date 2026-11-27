// Draws the power-ups: item boxes, oil slicks, rockets, shields and magnet beams.
// All original shapes drawn in code. Things on a bridge go in the `high` layer, the rest `low`.
import { Container, Graphics, Text } from "pixi.js";

function makeBox() {
  const c = new Container();
  const g = new Graphics()
    .roundRect(-15, -15, 30, 30, 7).fill("#2bb3a3")
    .roundRect(-15, -15, 30, 30, 7).stroke({ width: 3, color: "#ffffff" })
    .roundRect(-10, -10, 20, 20, 4).fill({ color: "#ffffff", alpha: 0.18 });
  const q = new Text({ text: "?", style: { fontFamily: "Bricolage Grotesque, system-ui, sans-serif", fontWeight: "800", fontSize: 22, fill: "#ffffff" }, anchor: 0.5 });
  c.addChild(g, q);
  return c;
}

function makeOil() {
  return new Graphics()
    .ellipse(0, 0, 30, 22).fill({ color: "#15171c", alpha: 0.9 })
    .ellipse(18, 10, 12, 9).fill({ color: "#15171c", alpha: 0.9 })
    .ellipse(-16, 12, 10, 8).fill({ color: "#15171c", alpha: 0.9 })
    .ellipse(-6, -6, 14, 6).fill({ color: "#7b6cff", alpha: 0.25 }); // a rainbow-ish sheen
}

function makeRocket() {
  return new Graphics()
    .poly([-12, -6, -18, -10, -16, 0, -18, 10, -12, 6]).fill("#c93b3b") // fins
    .roundRect(-14, -5, 26, 10, 5).fill("#f2f2f2")
    .poly([12, -5, 20, 0, 12, 5]).fill("#e8392f"); // nose
}

export class ItemsView {
  constructor({ low, high }) {
    this.low = low;
    this.high = high;
    this.boxes = [];
    this.oils = [];
    this.rockets = [];
    this.beams = new Graphics(); // magnet beams, redrawn every frame
    this.shields = new Graphics(); // shield bubbles, redrawn every frame
    high.addChild(this.beams, this.shields);
    this.time = 0;
  }

  // Puts each pooled shape in the right layer and shows only the ones in use.
  sync(pool, list, make, place) {
    while (pool.length < list.length) pool.push(make());
    pool.forEach((g, i) => {
      const it = list[i];
      g.visible = !!it;
      if (!it) return;
      const parent = it.layer === 1 ? this.high : this.low;
      if (g.parent !== parent) parent.addChildAt(g, 0);
      place(g, it);
    });
  }

  update(race, dt) {
    this.time += dt;
    const items = race.items;
    // Boxes spin and bob; a box coming back pops in.
    this.sync(this.boxes, items.boxes, makeBox, (g, b) => {
      const on = !(b.respawn > 0);
      g.visible = on;
      g.appear = on ? Math.min(1, (g.appear ?? 1) + dt * 4) : 0;
      g.position.set(b.x, b.y);
      g.rotation = Math.sin(this.time * 2 + b.x) * 0.35;
      g.scale.set(g.appear * (1 + Math.sin(this.time * 4 + b.y) * 0.06));
    });
    this.sync(this.oils, items.oils, makeOil, (g, o) => { g.position.set(o.x, o.y); });
    this.sync(this.rockets, items.rockets, makeRocket, (g, r) => { g.position.set(r.x, r.y); g.rotation = r.a; });

    // Shields: a shimmering bubble. Magnets: a crackling beam to the car being chased.
    this.shields.clear();
    this.beams.clear();
    for (const car of race.cars.values()) {
      if (car.shield > 0) {
        const r = 28 + Math.sin(this.time * 8) * 2;
        this.shields.circle(car.x, car.y, r).fill({ color: "#5ef2e6", alpha: 0.16 }).stroke({ width: 3, color: "#5ef2e6", alpha: 0.8 });
      }
      const target = car.magnet > 0 && car.magnetTarget ? race.cars.get(car.magnetTarget) : null;
      if (target) {
        const steps = 10;
        this.beams.moveTo(car.x, car.y);
        for (let i = 1; i <= steps; i++) {
          const t = i / steps, wob = i < steps ? (Math.random() - 0.5) * 14 : 0;
          this.beams.lineTo(car.x + (target.x - car.x) * t + wob, car.y + (target.y - car.y) * t + wob);
        }
        this.beams.stroke({ width: 4, color: "#ff5df0", alpha: 0.85 });
      }
    }
  }
}
