// Draws the track once into a container: grass, kerbs, asphalt, center line and start line.
import { Container, Graphics } from "pixi.js";
import { WORLD_W, WORLD_H, HALF_WIDTH } from "../sim/index.js";

export class TrackView {
  constructor(track) {
    this.track = track;
    this.container = new Container();

    const grass = new Graphics();
    grass.rect(0, 0, WORLD_W, WORLD_H).fill("#1f5c3a");
    for (let x = 0; x < WORLD_W; x += 80) grass.rect(x, 0, 40, WORLD_H).fill("#226340");

    const road = new Graphics();
    tracePath(road, track.points);
    road.stroke({ width: HALF_WIDTH * 2 + 14, color: "#f4f4f4", join: "round" });
    tracePath(road, track.points);
    road.stroke({ width: HALF_WIDTH * 2, color: "#3a3f47", join: "round" });

    this.container.addChild(grass, road, startLine(track));
  }

  destroy() {
    this.container.destroy({ children: true });
  }
}

export function tracePath(g, points) {
  g.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
  g.closePath();
}

// Two rows of black and white squares across the road at the start (index 0).
export function startLine(track) {
  const g = new Graphics();
  const sq = 12;
  for (let r = 0; r < 2; r++) {
    for (let k = -HALF_WIDTH; k < HALF_WIDTH; k += sq) {
      g.rect(r * sq - sq, k, sq, sq).fill(((k / sq + r) & 1) ? "#111111" : "#ffffff");
    }
  }
  const [dx, dy] = track.dirAt(0);
  g.position.set(track.points[0][0], track.points[0][1]);
  g.rotation = Math.atan2(dy, dx);
  return g;
}
