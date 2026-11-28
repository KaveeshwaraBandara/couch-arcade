// The camera. While a hole is played it looks up the hole from the south (the way the plans are
// drawn, so "up" on a phone's map is "away" on the TV) and frames the whole hole, flag and all, in
// the part of the screen the scoreboard doesn't cover. Before each hole it flies to the new tee,
// skims along the line from the tee to the flag, then rises into that view by the time play starts.
// After a hole it circles the flag behind the scorecard; in the lobby and on the results it drifts
// round the whole island.
import * as THREE from "three";
import { damp } from "../../../render3d/util.js";
import { INTRO_TIME } from "../constants.js";
import { holeOffset } from "./layout.js";

const FOV = 38;
const PLAY_PITCH = 0.93; // radians down from level while playing (about 53°)
const FILL = 0.94;
const T = Math.tan((FOV * Math.PI) / 360);

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const turn = (from, to) => Math.atan2(Math.sin(to - from), Math.cos(to - from));

export class LinksDirector {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.05, 2600);
    this.probe = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.05, 2600);
    this.want = { x: 0, z: 0, dist: 80, pitch: 0.55, yaw: 0 };
    this.cur = { x: 0, z: -6, dist: 90, pitch: 0.6, yaw: 0.4 };
    this.orbit = 0;
    this.fresh = true;
    this.v = new THREE.Vector3();
    this.reserve = 0; // the share of the screen's width on the left the scoreboard covers
    this.framed = new Map(); // `${hole}|${aspect}|${reserve}` → { x, z, dist }
  }

  place(cam, x, z, dist, pitch, yaw) {
    const h = Math.cos(pitch) * dist;
    cam.position.set(x + Math.sin(yaw) * h, Math.sin(pitch) * dist, z + Math.cos(yaw) * h);
    cam.lookAt(x, 0, z);
  }

  // Where to look from (at this pitch and yaw) so that `points` fill the free part of the screen:
  // right of the scoreboard, a little below the top. Tries a spot, sees where the points land on
  // screen, and corrects both how far back and where it looks.
  fit(points, pitch, yaw, aspect, reserve) {
    const cam = this.probe;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    let x = 0, z = 0;
    for (const p of points) { x += p.x; z += p.z; }
    x /= points.length;
    z /= points.length;
    let dist = 30;
    const left = -1 + 2 * reserve, right = 1, bottom = -1, top = 0.92;
    for (let i = 0; i < 6; i++) {
      this.place(cam, x, z, dist, pitch, yaw);
      cam.updateMatrixWorld();
      let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
      for (const p of points) {
        this.v.set(p.x, p.y, p.z).project(cam);
        minX = Math.min(minX, this.v.x); maxX = Math.max(maxX, this.v.x);
        minY = Math.min(minY, this.v.y); maxY = Math.max(maxY, this.v.y);
      }
      // Slide so the middle of the points sits in the middle of the free area…
      const dx = (left + right) / 2 - (minX + maxX) / 2, dy = (bottom + top) / 2 - (minY + maxY) / 2;
      const side = dx * dist * T * aspect, ahead = (dy * dist * T) / Math.sin(pitch);
      x -= Math.cos(yaw) * side - Math.sin(yaw) * ahead;
      z -= -Math.sin(yaw) * side - Math.cos(yaw) * ahead;
      // …and move back or in until they fill it.
      const s = Math.max((maxX - minX) / ((right - left) * FILL), (maxY - minY) / ((top - bottom) * FILL));
      dist *= Math.max(0.5, Math.min(2, s));
    }
    return { x, z, dist };
  }

  // The play view of hole n: its corners, its borders' tops and the flag.
  playView(n, hole, aspect) {
    const key = `${n}|${aspect.toFixed(2)}|${this.reserve.toFixed(2)}`;
    let v = this.framed.get(key);
    if (!v) {
      const o = holeOffset(n);
      const pts = [];
      for (const sx of [-1, 1]) for (const sz of [-1, 1]) for (const y of [0, 0.3]) pts.push({ x: o.x + (sx * hole.W) / 2, y, z: o.z + (sz * hole.H) / 2 });
      pts.push({ x: o.x + hole.cup.x, y: hole.cupY + 1.35, z: o.z + hole.cup.z });
      v = this.fit(pts, PLAY_PITCH, 0, aspect, this.reserve);
      if (this.framed.size > 40) this.framed.clear();
      this.framed.set(key, v);
    }
    return v;
  }

  // n: the course's hole being played (or -1), hole: that built hole.
  update(game, dt, aspect, n, hole) {
    const w = this.want;
    let rate = 1.4;
    if (hole && game.phase === "intro") {
      const o = holeOffset(n);
      const tee = { x: o.x + hole.tee.x, z: o.z + hole.tee.z }, cup = { x: o.x + hole.cup.x, z: o.z + hole.cup.z };
      const along = Math.atan2(-(cup.x - tee.x), -(cup.z - tee.z)); // looking from the tee to the flag
      const play = this.playView(n, hole, aspect);
      const k = Math.min(1, game.timer / INTRO_TIME);
      const glide = smooth(0.05, 0.55, k); // tee → flag, low
      const rise = smooth(0.5, 0.97, k); // up into the play view
      const gx = tee.x + (cup.x - tee.x) * glide, gz = tee.z + (cup.z - tee.z) * glide;
      w.x = gx + (play.x - gx) * rise;
      w.z = gz + (play.z - gz) * rise;
      w.dist = (4.6 - glide * 0.8) + (play.dist - 3.8) * rise;
      w.pitch = 0.3 + glide * 0.12 + (PLAY_PITCH - 0.42) * rise;
      w.yaw = along + turn(along, 0) * rise;
      rate = 2 + 12 * smooth(0, 0.3, k); // a swoop from wherever it was, then on the rails
    } else if (hole && game.phase === "play") {
      const v = this.playView(n, hole, aspect);
      w.x = v.x; w.z = v.z; w.dist = v.dist; w.pitch = PLAY_PITCH; w.yaw = 0;
      rate = 3;
    } else if (hole && game.phase === "scorecard") {
      const o = holeOffset(n);
      this.orbit += dt * 0.12;
      w.x = o.x + hole.cup.x;
      w.z = o.z + hole.cup.z;
      w.dist = 7.5;
      w.pitch = 0.5;
      w.yaw = Math.sin(this.orbit) * 0.8;
      rate = 0.9;
    } else {
      // Lobby and results: a slow drift round the island.
      this.orbit += dt * 0.035;
      w.x = 0;
      w.z = -6;
      w.dist = game.phase === "results" ? 62 : 78;
      w.pitch = game.phase === "results" ? 0.42 : 0.55;
      w.yaw = this.orbit;
      rate = 0.8;
    }
    if (game.phase === "intro" || game.phase === "play") this.orbit = 0;

    const c = this.cur;
    const k = this.fresh ? 1 : damp(rate, dt);
    this.fresh = false;
    c.x += (w.x - c.x) * k;
    c.z += (w.z - c.z) * k;
    c.dist += (w.dist - c.dist) * k;
    c.pitch += (w.pitch - c.pitch) * k;
    c.yaw += turn(c.yaw, w.yaw) * k;
    const cam = this.camera;
    this.place(cam, c.x, c.z, c.dist, c.pitch, c.yaw);
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }

  // The middle of what's in view and how big it is, for fitting the sun's shadows.
  focus() {
    return { x: this.cur.x, z: this.cur.z, r: Math.max(9, Math.min(42, this.cur.dist * 0.62)) };
  }
}
