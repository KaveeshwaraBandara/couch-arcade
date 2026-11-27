// The track's shape in 3D metres: centreline points, directions, how sharply it turns, and how
// high the road is (a bridge rises over the crossing). Everything in the 3D world that follows
// the road (asphalt, kerbs, barriers, lamps, cameras) is built from this.
import * as THREE from "three";
import { S, toX, toZ, meshGeometry } from "./util.js";
import { WALL_MARGIN } from "../sim/constants.js";

export const BRIDGE_HEIGHT = 6.5; // metres of clearance for the road underneath
const RAMP = 0.08; // each ramp is this much of a lap long

export class TrackGeo {
  constructor(track) {
    this.track = track;
    const n = (this.n = track.n);
    this.half = track.halfWidth * S; // half the road width, metres
    this.wall = (track.halfWidth + WALL_MARGIN) * S; // where the sim's wall is
    this.pts = track.points.map(([x, y]) => new THREE.Vector3(toX(x), 0, toZ(y)));
    this.tan = this.pts.map((_, i) => {
      const [dx, dy] = track.dirAt(i);
      return new THREE.Vector3(dx, 0, dy);
    });
    // Left of the direction of travel, looking down from above with +Z towards the viewer.
    this.nrm = this.tan.map((t) => new THREE.Vector3(-t.z, 0, t.x));
    // How hard the road bends here (+ one way, − the other), from directions a little before and after.
    this.turn = this.tan.map((_, i) => {
      const a = this.tan[(i - 6 + n) % n], b = this.tan[(i + 6) % n];
      return a.x * b.z - a.z * b.x;
    });
    this.seg = (track.length * S) / n; // metres between points
    this.height = this.pts.map((_, i) => this.bridgeHeight(i));
    this.pts.forEach((p, i) => (p.y = this.height[i]));
    // Bounds of the road, for placing scenery around it.
    const box = new THREE.Box3().setFromPoints(this.pts);
    this.bounds = box;
  }

  // Road height at point i: up on the bridge stretch, with smooth ramps either side.
  bridgeHeight(i) {
    const b = this.track.bridge;
    if (!b) return 0;
    const n = this.n, ramp = Math.round(RAMP * n);
    if (i >= b.from && i <= b.to) return BRIDGE_HEIGHT;
    const before = (b.from - i + n) % n, after = (i - b.to + n) % n;
    const d = Math.min(before, after);
    if (d >= ramp) return 0;
    const t = 1 - d / ramp;
    return BRIDGE_HEIGHT * t * t * (3 - 2 * t);
  }

  // Distance (metres) from a 3D point to the nearest bit of road centreline, anywhere on the lap.
  distToRoad(x, z) {
    let best = Infinity;
    for (let i = 0; i < this.n; i += 2) {
      const p = this.pts[i];
      const d = (p.x - x) ** 2 + (p.z - z) ** 2;
      if (d < best) best = d;
    }
    return Math.sqrt(best);
  }

  // True if a wall/barrier at offset `off` from point i is really there in the simulation:
  // where two stretches of road run close together, the sim has no wall between them.
  wallAt(i, off) {
    const p = this.pts[i], nn = this.nrm[i];
    return this.distToRoad(p.x + nn.x * off, p.z + nn.z * off) > Math.abs(off) - 0.6;
  }

  // Nearest point index to a sim position, searching near `guess` (or everywhere), and only on
  // the bridge or under it (layer) so a car at the crossing finds its own road.
  nearest(x, y, guess, layer) {
    const t = this.track;
    if (guess >= 0) return t.nearestIndex(x, y, guess).idx;
    let best = 0, bestD = Infinity;
    for (let i = 0; i < this.n; i++) {
      if (t.layerAt(i) !== (layer ?? 0)) continue;
      const p = t.points[i];
      const d = (p[0] - x) ** 2 + (p[1] - y) ** 2;
      if (d < bestD) { bestD = d; best = i; }
    }
    return best;
  }

  // A strip along the road between two sideways offsets (metres; + is left), lifted by `y`.
  // `vScale` is metres per texture repeat along the road. `only(i)` can skip pieces.
  ribbon(offA, offB, y, vScale, { only, yB = y, uScale = 1 } = {}) {
    const pos = [], uv = [], idx = [];
    let k = 0;
    for (let i = 0; i < this.n; i++) {
      if (only && !only(i)) continue;
      const j = (i + 1) % this.n;
      for (const [m, v] of [[i, i], [j, i + 1]]) {
        const p = this.pts[m], nn = this.nrm[m];
        pos.push(p.x + nn.x * offA, p.y + y, p.z + nn.z * offA, p.x + nn.x * offB, p.y + yB, p.z + nn.z * offB);
        const vv = (v * this.seg) / vScale;
        uv.push(0, vv, uScale, vv);
      }
      idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      k += 4;
    }
    const g = meshGeometry(pos, uv, idx);
    // Make sure the strip faces up (the winding depends on which way the track runs).
    if (g.attributes.normal.count && g.attributes.normal.getY(0) < 0) {
      g.index.array.reverse();
      g.computeVertexNormals();
    }
    return g;
  }
}
