// One sprite group per car, kept in sync with the race. Name labels live in screen space so they
// stay sharp and readable at any zoom.
import { Container, Sprite, Text } from "pixi.js";
import { carModel } from "./car-colors.js";
import { playerNumber } from "../sim/constants.js";

export const CAR_LENGTH = 44; // world units, nose to tail

const LABEL_STYLE = {
  fontFamily: "Atkinson Hyperlegible, system-ui, sans-serif",
  fontSize: 16,
  fontWeight: "700",
  fill: "#ffffff",
  stroke: { color: "#000000", width: 4, alpha: 0.6, join: "round" },
};

class CarView {
  constructor(car, tex) {
    this.tex = tex;
    this.root = new Container(); // positioned at the car, rotated so +x is the car's nose
    this.shadow = new Sprite({ anchor: 0.5, tint: 0x000000, alpha: 0.28 });
    this.flame = new Sprite({ texture: tex.flame, anchor: { x: 0.5, y: 0.1 }, tint: 0xff8a1c });
    this.flame.rotation = Math.PI / 2; // the flame image points up; turn it to point backwards
    this.flame.position.set(-CAR_LENGTH / 2 + 4, 0);
    this.body = new Sprite({ anchor: 0.5 });
    this.body.rotation = Math.PI / 2; // Kenney cars face up; our angle 0 faces right
    this.root.addChild(this.shadow, this.flame, this.body);
    // A faint copy drawn above any bridge, so a car driving underneath is never lost from view.
    this.ghost = new Sprite({ anchor: 0.5, alpha: 0.35 });
    this.label = new Text({ text: car.name, style: LABEL_STYLE, anchor: { x: 0.5, y: 1 } });
    this.skin = "";
    this.squash = 0; // 1 right after a bump, easing back to 0
  }

  update(car, view, dt) {
    const skin = `${carModel(car)}:${car.color}`;
    if (skin !== this.skin) {
      this.skin = skin;
      const t = this.tex.car(carModel(car), car.color);
      this.body.texture = t;
      this.shadow.texture = t;
      this.ghost.texture = t;
      this.baseScale = CAR_LENGTH / t.height;
      this.shadow.scale.set(this.baseScale);
      this.shadow.rotation = Math.PI / 2;
    }
    // Squash on bumps: a little wider and shorter, springing back.
    this.squash = Math.max(0, this.squash - dt * 5);
    const q = Math.sin(this.squash * Math.PI) * 0.18;
    this.body.scale.set(this.baseScale * (1 + q), this.baseScale * (1 - q));
    this.ghost.scale.copyFrom(this.body.scale);
    this.ghost.position.set(car.x, car.y);
    this.ghost.rotation = car.a + Math.PI / 2;
    this.ghost.visible = car.layer !== 1;
    this.root.position.set(car.x, car.y);
    this.root.rotation = car.a;
    // The shadow falls down-right on screen whichever way the car points.
    const ox = 3, oy = 4, c = Math.cos(-car.a), s = Math.sin(-car.a);
    this.shadow.position.set(ox * c - oy * s, ox * s + oy * c);
    this.root.alpha = car.connected === false ? 0.35 : 1;

    this.flame.visible = car.boostLeft > 0;
    if (this.flame.visible) this.flame.scale.set(0.45 + Math.random() * 0.1, 0.5 + Math.random() * 0.35);

    // "#3 Ada": the number matches the player's colour, for anyone who can't tell colours apart.
    const label = `#${playerNumber(car.color)} ${car.name}${car.finished ? " ✓" : ""}`;
    if (this.label.text !== label) this.label.text = label;
    this.label.position.set(view.x + car.x * view.scale, view.y + car.y * view.scale - 22 * Math.max(0.6, view.scale));
    this.label.alpha = this.root.alpha;
  }

  destroy() {
    this.root.destroy({ children: true });
    this.ghost.destroy();
    this.label.destroy();
  }
}

export class CarLayer {
  // low: cars on the ground. high: cars up on a bridge (drawn over the bridge deck).
  constructor({ low, high, ghosts }, screenLayer, tex) {
    this.low = low;
    this.high = high;
    this.ghosts = ghosts;
    this.screenLayer = screenLayer;
    this.tex = tex;
    this.views = new Map(); // pid -> CarView
  }

  update(race, dt, view, events = []) {
    for (const ev of events) {
      if (ev.kind !== "bump") continue;
      for (const pid of [ev.pid, ev.other]) { const v = this.views.get(pid); if (v) v.squash = 1; }
    }
    for (const [pid, v] of this.views) {
      if (!race.cars.has(pid)) { v.destroy(); this.views.delete(pid); }
    }
    for (const car of race.cars.values()) {
      let v = this.views.get(car.pid);
      if (!v) {
        v = new CarView(car, this.tex);
        this.views.set(car.pid, v);
        this.screenLayer.addChild(v.label);
        this.ghosts.addChild(v.ghost);
      }
      const parent = car.layer === 1 ? this.high : this.low;
      if (v.root.parent !== parent) parent.addChild(v.root);
      v.update(car, view, dt);
    }
  }
}
