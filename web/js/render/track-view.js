// Draws a track once: grass, asphalt with white edges, kerbs on corners, the start line, and
// decorations. Layers, bottom to top:
//   ground  under every car
//   bridge  the bridge deck (figure-eight track): over cars underneath, under cars on top
//   canopy  tree tops, over every car
import { Container, FillPattern, Graphics, Sprite, TilingSprite } from "pixi.js";
import { WORLD_W, WORLD_H } from "../sim/index.js";
import { hashString } from "../sim/random.js";
import { arcLengths, placeDecorations, turnAmounts } from "./track-shape.js";

const KERB_BLOCK = 18; // world units per kerb block
const KERB_WIDTH = 10;

export class TrackView {
  constructor(track, tex) {
    this.track = track;
    const theme = { grass: "#ffffff", asphalt: "#8d9aa1", kerb: "#e8392f", ...track.theme };
    const hw = track.halfWidth;
    this.ground = new Container();
    this.canopy = new Container();
    this.bridge = null;

    // Grass reaches well past the world so zooming out never shows an empty edge.
    const grass = new TilingSprite({ texture: tex.grass, width: WORLD_W + 2000, height: WORLD_H + 2000, tint: theme.grass });
    grass.position.set(-1000, -1000);
    grass.tileScale.set(0.75);

    const road = new Graphics();
    paintRoad(road, track.points, true, hw, tex, theme);

    this.ground.addChild(grass, road, kerbs(track, theme.kerb), startLine(track));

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

    if (track.bridge) this.bridge = bridgeDeck(track, tex, theme);
  }

  destroy() {
    this.ground.destroy({ children: true });
    this.canopy.destroy({ children: true });
    this.bridge?.destroy({ children: true });
  }
}

function tracePath(g, points, closed) {
  g.moveTo(points[0][0], points[0][1]);
  for (let i = 1; i < points.length; i++) g.lineTo(points[i][0], points[i][1]);
  if (closed) g.closePath();
}

// White edge lines, then textured asphalt, then a fine grain so it doesn't look flat.
function paintRoad(g, points, closed, hw, tex, theme) {
  const cap = closed ? "round" : "butt";
  tracePath(g, points, closed);
  g.stroke({ width: hw * 2 + 8, color: "#f4f6f6", join: "round", cap });
  tracePath(g, points, closed);
  g.stroke({ width: hw * 2 - 2, fill: new FillPattern(tex.asphalt, "repeat"), color: theme.asphalt, join: "round", cap });
  tracePath(g, points, closed);
  g.stroke({ width: hw * 2 - 2, fill: new FillPattern(tex.grain, "repeat"), join: "round", cap });
}

// The bridge: its shadow on the road below, concrete railings, and the deck.
function bridgeDeck(track, tex, theme) {
  const { from, to } = track.bridge;
  const pts = track.points.slice(from, to + 1);
  const hw = track.halfWidth;
  const c = new Container();
  const shadow = new Graphics();
  tracePath(shadow, pts.map(([x, y]) => [x + 10, y + 16]), false);
  shadow.stroke({ width: hw * 2 + 18, color: "#000000", alpha: 0.28, join: "round", cap: "butt" });
  const rails = new Graphics();
  tracePath(rails, pts, false);
  rails.stroke({ width: hw * 2 + 22, color: "#59636b", join: "round", cap: "butt" });
  tracePath(rails, pts, false);
  rails.stroke({ width: hw * 2 + 14, color: "#9aa6ad", join: "round", cap: "butt" });
  const deck = new Graphics();
  paintRoad(deck, pts, false, hw, tex, theme);
  c.addChild(shadow, rails, deck);
  return c;
}

// Kerb blocks along both road edges wherever the road turns sharply.
function kerbs(track, kerbColor) {
  const g = new Graphics();
  const turns = turnAmounts(track);
  const along = arcLengths(track);
  const hw = track.halfWidth;
  const r0 = hw - 4, r1 = hw - 4 + KERB_WIDTH;
  for (let i = 0; i < track.n; i++) {
    if (Math.abs(turns[i]) < 0.3) continue;
    const j = (i + 1) % track.n;
    const [ax, ay] = track.dirAt(i), [bx, by] = track.dirAt(j);
    const a = track.points[i], b = track.points[j];
    const color = Math.floor(along[i] / KERB_BLOCK) % 2 ? kerbColor : "#ffffff";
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
  const hw = track.halfWidth;
  for (let r = 0; r < 2; r++) {
    for (let k = -hw; k < hw; k += sq) {
      g.rect(r * sq - sq, k, sq, Math.min(sq, hw - k)).fill((Math.floor(k / sq) + r) & 1 ? "#1b1b1b" : "#ffffff");
    }
  }
  const [dx, dy] = track.dirAt(0);
  g.position.set(track.points[0][0], track.points[0][1]);
  g.rotation = Math.atan2(dy, dx);
  return g;
}
