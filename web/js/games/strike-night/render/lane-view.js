// The alley, drawn in perspective every frame (the camera moves, so the shapes change): the
// lane and its boards, aiming arrows, gutters, the pit, neon lines and the sign over the pins.
// Plain shapes from code; nothing here moves the game.
import { Container, Graphics, Text } from "pixi.js";
import { LANE_HALF, GUTTER_WIDTH, HEAD_PIN_Z, DECK_END_Z, PIT_LENGTH, DECK_Z, AIM_RANGE } from "../constants.js";
import { PIN_SPOTS } from "../sim/rack.js";
import { NEAR } from "./camera.js";

const WALL = LANE_HALF + GUTTER_WIDTH; // the walls beside the gutters
const LANE_END = HEAD_PIN_Z + 110; // the end of the pin deck; the pit is behind it
const PIT_Z = DECK_END_Z + PIT_LENGTH / 2; // the pit behind the pins
const BACK_Z = PIT_Z + 40; // the wall at the back of the pit
const HOOD_Z = HEAD_PIN_Z + 20; // the panel hanging above the pins, with the sign on it
const APPROACH_Z = -600; // where the floor behind the foul line starts
const SIDE = 700; // how far the floor reaches beside the lane
const BOARDS = 39; // a lane is 39 boards wide; the arrows sit on every fifth one

const C = {
  floor: 0x0c0a22, approach: 0x1d1f55, lane: 0x2a2e78, deck: 0x34398c, board: 0x7a82ff,
  gutter: 0x07061a, pit: 0x040312, wall: 0x150f38, hood: 0x1b1147, kick: 0x221a58,
  pink: 0xff3fa4, cyan: 0x3ff0ff, amber: 0xffc94a, foul: 0xff3f6c,
};

export class LaneView {
  constructor() {
    this.root = new Container();
    this.g = new Graphics();
    // The sign's letters are drawn big and scaled down, so they stay sharp close up.
    this.sign = new Text({
      text: "STRIKE NIGHT",
      style: {
        fontFamily: "Bricolage Grotesque, Segoe UI, sans-serif", fontWeight: "800", fontSize: 120, fill: "#ffe3f3",
        letterSpacing: 6, dropShadow: { color: "#ff3fa4", blur: 18, distance: 0, alpha: 1 },
      },
    });
    this.sign.anchor.set(0.5);
    this.root.addChild(this.g, this.sign);
    this.low = false; // low graphics: no glow under the neon lines
    this.drawn = "";
  }

  draw(project, cam, game, w, h) {
    // Most of the time (aiming, watching the pins) nothing here moves: skip redrawing then.
    const aiming = game.phase === "intro" || game.phase === "aim";
    const key = `${cam.z.toFixed(1)}|${cam.x.toFixed(1)}|${w}|${h}|${aiming ? game.aim.toFixed(3) : "-"}|${this.low}`;
    if (key === this.drawn) return;
    this.drawn = key;
    const g = this.g;
    g.clear();
    const zMin = cam.z + NEAR + 1;
    const P = (x, y, z) => project(x, y, Math.max(z, zMin));
    // A flat rectangle on the floor (y = height), between x0…x1 and z0…z1.
    const floor = (x0, x1, z0, z1, y, color, alpha = 1) => {
      if (z1 <= zMin) return;
      const a = P(x0, y, z0), b = P(x1, y, z0), c = P(x1, y, z1), d = P(x0, y, z1);
      g.poly([a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]).fill({ color, alpha });
    };
    // A wall facing the camera at distance z.
    const front = (x0, x1, y0, y1, z, color, alpha = 1) => {
      if (z <= zMin) return;
      const a = P(x0, y0, z), c = P(x1, y1, z);
      g.rect(a[0], c[1], c[0] - a[0], a[1] - c[1]).fill({ color, alpha });
    };
    // A wall along the lane at x, from z0 to z1 and y0 to y1.
    const side = (x, z0, z1, y0, y1, color) => {
      if (z1 <= zMin) return;
      const a = P(x, y0, z0), b = P(x, y0, z1), c = P(x, y1, z1), d = P(x, y1, z0);
      g.poly([a[0], a[1], b[0], b[1], c[0], c[1], d[0], d[1]]).fill({ color });
    };
    const line = (x0, z0, x1, z1, y, color, width, alpha = 1) => {
      if (Math.max(z0, z1) <= zMin) return;
      const a = P(x0, y, z0), b = P(x1, y, z1);
      g.moveTo(a[0], a[1]).lineTo(b[0], b[1]).stroke({ color, width, alpha });
    };
    // Neon: a wide faint stroke under a thin bright one.
    const neon = (x0, z0, x1, z1, y, color) => {
      if (!this.low) line(x0, z0, x1, z1, y, color, 10, 0.16);
      line(x0, z0, x1, z1, y, color, 2.5, 1);
    };

    // Back wall, floor beside the lane, and its neon stripes.
    front(-SIDE * 3, SIDE * 3, 0, 900, BACK_Z, C.wall);
    floor(-SIDE * 3, -WALL, APPROACH_Z, BACK_Z, 0, C.floor);
    floor(WALL, SIDE * 3, APPROACH_Z, BACK_Z, 0, C.floor);
    for (const [x, color] of [[WALL + 45, C.pink], [WALL + 160, C.cyan], [WALL + 330, C.amber]]) {
      neon(-x, 0, -x, BACK_Z, 0, color);
      neon(x, 0, x, BACK_Z, 0, color);
    }

    // The pit behind the pins, the gutters, and the low walls (kickbacks) beside the pin deck.
    floor(-WALL, WALL, LANE_END, BACK_Z, -12, C.pit);
    floor(-WALL, -LANE_HALF, 0, LANE_END, -5, C.gutter);
    floor(LANE_HALF, WALL, 0, LANE_END, -5, C.gutter);
    side(-WALL, DECK_Z - 160, BACK_Z, 0, 60, C.kick);
    side(WALL, DECK_Z - 160, BACK_Z, 0, 60, C.kick);
    neon(-WALL, DECK_Z - 160, -WALL, BACK_Z, 60, C.cyan);
    neon(WALL, DECK_Z - 160, WALL, BACK_Z, 60, C.cyan);

    // The approach (where the bowler stands) and the foul line.
    floor(-WALL - 40, WALL + 40, APPROACH_Z, 0, 0, C.approach);
    neon(-WALL - 40, 0, WALL + 40, 0, 0.5, C.foul);

    // The lane: boards, the pin deck, aiming arrows and the spots where pins stand.
    floor(-LANE_HALF, LANE_HALF, 0, LANE_END, 0, C.lane);
    floor(-LANE_HALF, LANE_HALF, DECK_Z, LANE_END, 0, C.deck);
    const boardX = (b) => -LANE_HALF + (b * 2 * LANE_HALF) / BOARDS;
    for (let b = 5; b < BOARDS; b += 5) line(boardX(b), 0, boardX(b), LANE_END, 0, C.board, 1, 0.28);
    for (let i = 0; i < 7; i++) {
      const x = boardX(5 + i * 5) - 0.5 * (2 * LANE_HALF) / BOARDS;
      const z = 420 + (3 - Math.abs(i - 3)) * 28; // a V of arrows pointing at the pins
      const a = P(x - 3.5, 0, z), b = P(x + 3.5, 0, z), c = P(x, 0, z + 34);
      if (z > zMin) g.poly([a[0], a[1], b[0], b[1], c[0], c[1]]).fill({ color: C.cyan, alpha: 0.85 });
    }
    for (const [x, z] of PIN_SPOTS) floor(x - 3, x + 3, z - 3, z + 3, 0.2, C.board, 0.35);
    neon(-LANE_HALF, 0, -LANE_HALF, LANE_END, 0.3, C.pink);
    neon(LANE_HALF, 0, LANE_HALF, LANE_END, 0.3, C.pink);

    // Aiming: a dashed guide straight down the lane from the ball.
    if (game.phase === "intro" || game.phase === "aim") {
      const x = game.aim * AIM_RANGE;
      for (let z = 30; z < 1100; z += 70) line(x, z, x, z + 35, 0.5, C.amber, 3, 0.75);
    }

    // The panel over the pins, its neon edge and the sign.
    front(-420, 420, 72, 220, HOOD_Z, C.hood);
    neon(-420, HOOD_Z, 420, HOOD_Z, 72, C.pink);
    const [sx, sy, s] = project(0, 128, HOOD_Z);
    this.sign.visible = HOOD_Z > zMin;
    this.sign.position.set(sx, sy);
    this.sign.scale.set((s * 20) / 120); // letters about 20 cm tall
  }
}
