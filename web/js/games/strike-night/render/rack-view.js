// The pins and the ball as sprites, placed in perspective each frame. Falling pins tip over
// toward the way they were knocked; a fresh set of pins fades in.
import { Container, Sprite } from "pixi.js";
import { COLORS } from "../../../sim/constants.js";
import { AIM_RANGE, BALL_RADIUS } from "../constants.js";
import { PIN_TEX_SCALE, BALL_TEX_SCALE } from "./textures.js";

export class RackView {
  // layers: { shadows, things } (things are sorted so nearer sprites cover farther ones)
  constructor(layers, tex) {
    this.tex = tex;
    this.things = layers.things;
    this.things.sortableChildren = true;
    this.pins = Array.from({ length: 10 }, () => {
      const shadow = new Sprite(tex.shadow);
      shadow.anchor.set(0.5);
      const sprite = new Sprite(tex.pin);
      sprite.anchor.set(0.5, 1); // the pin's foot
      layers.shadows.addChild(shadow);
      this.things.addChild(sprite);
      return { sprite, shadow, fade: 1 };
    });
    this.ballShadow = new Sprite(tex.shadow);
    this.ballShadow.anchor.set(0.5);
    this.ball = new Sprite();
    this.ball.anchor.set(0.5);
    layers.shadows.addChild(this.ballShadow);
    this.things.addChild(this.ball);
    this.rack = null;
    this.time = 0;
  }

  update(game, project, dt) {
    this.time += dt;
    if (game.rack !== this.rack) {
      // A fresh rack fades in (not on the very first frame: that one is just there).
      if (this.rack !== null) for (const v of this.pins) v.fade = 0;
      this.rack = game.rack;
    }
    game.pins.forEach((p, i) => this.drawPin(p, this.pins[i], project, dt, i));
    this.drawBall(game, project);
  }

  drawPin(p, v, project, dt, i) {
    const show = p.state !== "gone";
    v.sprite.visible = v.shadow.visible = show;
    if (!show) return;
    v.fade = Math.min(1, v.fade + dt * 3);
    const [x, y, s] = project(p.x, 0, p.z);
    const k = s / PIN_TEX_SCALE;
    // Tipping sideways turns the sprite; tipping toward or away from us squashes it.
    const tip = (p.fall * Math.PI) / 2;
    v.sprite.position.set(x, y);
    v.sprite.rotation = tip * Math.sin(p.dir) + Math.sin(this.time * 26 + i) * p.wobble * 0.14;
    v.sprite.scale.set(k, k * (1 - p.fall * 0.72 * Math.abs(Math.cos(p.dir))));
    v.sprite.alpha = v.fade;
    v.sprite.zIndex = -p.z;
    v.shadow.position.set(x, y);
    v.shadow.scale.set((s * 18 * (1 + p.fall)) / 64, (s * 7) / 64);
    v.shadow.alpha = 0.7 * v.fade;
  }

  drawBall(game, project) {
    const bowler = game.players.get(game.order[game.turn]);
    let b = game.ball;
    if (!b && bowler && (game.phase === "intro" || game.phase === "aim")) {
      b = { x: game.aim * AIM_RANGE, z: 0, roll: 0, gutter: 0, gone: false, curve: 0 }; // waiting at the foul line
    }
    const show = !!b && !b.gone && !!bowler;
    this.ball.visible = this.ballShadow.visible = show;
    if (!show) return;
    this.ball.texture = this.tex.ball(COLORS[bowler.color % COLORS.length]);
    const lift = b.gutter ? BALL_RADIUS - 5 : BALL_RADIUS; // down in the gutter channel
    const [x, y, s] = project(b.x, lift, b.z);
    this.ball.position.set(x, y);
    this.ball.scale.set(s / BALL_TEX_SCALE);
    this.ball.rotation = (b.roll / BALL_RADIUS) * 0.3 * (b.curve < 0 ? -1 : 1);
    this.ball.zIndex = -b.z;
    const [fx, fy] = project(b.x, b.gutter ? -5 : 0, b.z);
    this.ballShadow.position.set(fx, fy);
    this.ballShadow.scale.set((s * 30) / 64, (s * 9) / 64);
  }
}
