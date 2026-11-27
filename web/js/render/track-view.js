// Draws a track once: grass, asphalt with white edges, kerbs on corners, the start line, and
// decorations. `ground` goes under the cars; `canopy` (tree tops) goes over them.
import { Container, FillPattern, Graphics, Sprite, TilingSprite } from "pixi.js";
import { WORLD_W, WORLD_H, HALF_WIDTH } from "../sim/index.js";
import { hashString } from "../sim/random.js";
import { arcLengths, placeDecorations, turnAmounts } from "./track-shape.js";

const KERB_BLOCK = 18; // world units per red or white kerb block
const KERB_WIDTH = 10;

export class TrackView {
  constructor(track, tex) {
    this.track = track;
    this.ground = new Container();
    this.canopy = new Container();

    // Grass reaches well past the world so zooming out never shows an empty edge.
    const grass = new TilingSprite({ texture: tex.grass, width: WORLD_W + 2000, height: WORLD_H + 2000 });
    grass.position.set(-1000, -1000);
    grass.tileScale.set(0.75);

    const road = new Graphics();
    tracePath(road, track.points);
    road.stroke({ width: HALF_WIDTH * 2 + 8, color: "#f4f6f6", join: "round" }); // white edge lines
    tracePath(road, track.points);
    road.stroke({ width: HALF_WIDTH * 2 - 2, fill: new FillPattern(tex.asphalt, "repeat"), color: "#8d9aa1", join: "round" });
    tracePath(road, track.points);
    road.stroke({ width: HALF_WIDTH * 2 - 2, fill: new FillPattern(tex.grain, "repeat"), join: "round" });

    this.ground.addChild(grass, road, kerbs(track), startLine(track));

    for (const d of placeDecorations(track, hashString(JSON.stringify(track.control)))) {
      const texture = {
        treeLarge: tex.treeLarge, treeSmall: tex.treeSmall, tires: tex.tiresRed, barrel: tex.barrelRed, cone: tex.cone,
      }[d.kind];
      const s = new Sprite({ texture, anchor: 0.5 });
      s.position.set(d.x, d.y);
      s.rotation = d.rot;
      s.scale.set(d.scale);
      (d.kind.startsWith("tree") ? this.canopy : this.ground).addChild(s);
    }
  }

  destroy() {
    this.ground.destroy({ children: true });
    this.canopy.destroy({ children: true });
  }
}

export function tracePath(g, points) {
  g.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
  g.closePath();
}

// Red and white blocks along both road edges wherever the road turns sharply.
function kerbs(track) {
  const g = new Graphics();
  const turns = turnAmounts(track);
  const along = arcLengths(track);
  const r0 = HALF_WIDTH - 4, r1 = HALF_WIDTH - 4 + KERB_WIDTH;
  for (let i = 0; i < track.n; i++) {
    if (Math.abs(turns[i]) < 0.3) continue;
    const j = (i + 1) % track.n;
    const [ax, ay] = track.dirAt(i), [bx, by] = track.dirAt(j);
    const a = track.points[i], b = track.points[j];
    const color = Math.floor(along[i] / KERB_BLOCK) % 2 ? "#e8392f" : "#ffffff";
    for (const side of [-1, 1]) {
      // Normal to the road at each end of this little segment, pointing to `side`.
      const na = [-ay * side, ax * side], nb = [-by * side, bx * side];
      g.poly([
        a[0] + na[0] * r0, a[1] + na[1] * r0,
        a[0] + na[0] * r1, a[1] + na[1] * r1,
        b[0] + nb[0] * r1, b[1] + nb[1] * r1,
        b[0] + nb[0] * r0, b[1] + nb[1] * r0,
      ]).fill(color);
    }
  }
  return g;
}

// Two rows of black and white squares across the road at the start (index 0).
function startLine(track) {
  const g = new Graphics();
  const sq = 12;
  for (let r = 0; r < 2; r++) {
    for (let k = -HALF_WIDTH; k < HALF_WIDTH; k += sq) {
      g.rect(r * sq - sq, k, sq, sq).fill(((k / sq + r) & 1) ? "#1b1b1b" : "#ffffff");
    }
  }
  const [dx, dy] = track.dirAt(0);
  g.position.set(track.points[0][0], track.points[0][1]);
  g.rotation = Math.atan2(dy, dx);
  return g;
}
