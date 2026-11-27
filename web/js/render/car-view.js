// One drawing per car, kept in sync with the race. Name labels live in screen space so they
// stay sharp and readable at any zoom.
import { Container, Graphics, Text } from "pixi.js";
import { COLORS } from "../sim/index.js";

const LABEL_STYLE = {
  fontFamily: "Atkinson Hyperlegible, system-ui, sans-serif",
  fontSize: 16,
  fontWeight: "700",
  fill: "#ffffff",
  stroke: { color: "#000000", width: 4, alpha: 0.6, join: "round" },
};

class CarView {
  constructor(car) {
    this.root = new Container();
    this.body = new Graphics();
    this.flame = new Graphics().poly([-18, -7, -44, 0, -18, 7]).fill({ color: "#ffbe3c", alpha: 0.85 });
    this.root.addChild(this.flame, this.body);
    this.label = new Text({ text: car.name, style: LABEL_STYLE, anchor: { x: 0.5, y: 1 } });
    this.color = -1;
  }

  update(car, view) {
    if (car.color !== this.color) {
      this.color = car.color;
      const col = COLORS[car.color % COLORS.length];
      this.body.clear()
        .roundRect(-17, -9, 36, 22, 6).fill({ color: "#000000", alpha: 0.35 })
        .roundRect(-19, -11, 38, 22, 6).fill(col)
        .roundRect(2, -8, 10, 16, 3).fill({ color: "#141e28", alpha: 0.8 })
        .rect(-14, -14, 9, 4).rect(-14, 10, 9, 4).rect(8, -14, 9, 4).rect(8, 10, 9, 4).fill("#111111");
    }
    this.root.position.set(car.x, car.y);
    this.root.rotation = car.a;
    this.root.alpha = car.connected === false ? 0.35 : 1;
    this.flame.visible = car.boostLeft > 0;
    this.flame.scale.x = 0.8 + Math.random() * 0.4;

    const label = car.finished ? `${car.name} ✓` : car.name;
    if (this.label.text !== label) this.label.text = label;
    this.label.position.set(view.x + car.x * view.scale, view.y + (car.y - 18) * view.scale);
    this.label.alpha = this.root.alpha;
  }

  destroy() {
    this.root.destroy({ children: true });
    this.label.destroy();
  }
}

export class CarLayer {
  constructor(worldLayer, screenLayer) {
    this.worldLayer = worldLayer;
    this.screenLayer = screenLayer;
    this.views = new Map(); // pid -> CarView
  }

  update(race, dt, view) {
    for (const [pid, v] of this.views) {
      if (!race.cars.has(pid)) { v.destroy(); this.views.delete(pid); }
    }
    for (const car of race.cars.values()) {
      let v = this.views.get(car.pid);
      if (!v) {
        v = new CarView(car);
        this.views.set(car.pid, v);
        this.worldLayer.addChild(v.root);
        this.screenLayer.addChild(v.label);
      }
      v.update(car, view);
    }
  }
}
