// The camera. In a fight it always looks across the arena from the same side (so "up" on a phone's
// stick is always "away" on screen) and moves in to frame the saucers still on the floor, so a
// last-two showdown fills the screen. Before a round it swoops round the arena and settles into that
// view by GO; after a round it circles the winner; in the lobby and on the results it drifts round
// the whole arena. Hits shake it a little (unless the player turned shaking off).
import * as THREE from "three";
import { damp } from "../../../render3d/util.js";
import { arenaRadius } from "../sim/arena.js";
import { COUNTDOWN } from "../constants.js";

const FOV = 40;
const PLAY_PITCH = 0.98; // radians down from level in a fight (about 56°)
const MIN_FRAME = 7; // metres: the smallest circle round the action the camera frames
const EDGE_ROOM = 3.5; // metres of floor kept in view round the saucers
const SWOOP = 2.6; // seconds of the countdown the swoop takes (it ends before GO)

export class SumoDirector {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 2000);
    this.center = new THREE.Vector3();
    this.want = { x: 0, z: 0, dist: 26, pitch: 0.6, yaw: 0 };
    this.cur = { x: 0, z: 0, dist: 30, pitch: 0.55, yaw: 0.8 };
    this.shakeAmt = 0;
    this.time = 0;
    this.orbit = 0;
    this.fresh = true;
    this.probe = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 2000);
    this.p = new THREE.Vector3();
  }

  shake(amount) {
    this.shakeAmt = Math.min(1, this.shakeAmt + amount);
  }

  // How far back the camera must be (at this pitch and yaw) for a circle of radius r on the floor
  // round (x, z) to fill `fill` of the picture. Tries a distance, sees where the circle lands on
  // screen, and corrects: three goes are plenty.
  fit(x, z, r, pitch, yaw, aspect, fill = 0.9) {
    const cam = this.probe;
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
    let dist = r * 2.5;
    for (let i = 0; i < 3; i++) {
      this.place(cam, x, z, dist, pitch, yaw);
      cam.updateMatrixWorld();
      let m = 0;
      for (let k = 0; k < 16; k++) {
        const a = (k / 16) * Math.PI * 2;
        this.p.set(x + Math.cos(a) * r, 0, z + Math.sin(a) * r).project(cam);
        m = Math.max(m, Math.abs(this.p.x), Math.abs(this.p.y));
      }
      dist *= Math.max(0.5, Math.min(2, m / fill));
    }
    return dist;
  }

  place(cam, x, z, dist, pitch, yaw) {
    const horiz = Math.cos(pitch) * dist;
    cam.position.set(x + Math.sin(yaw) * horiz, Math.sin(pitch) * dist, z + Math.cos(yaw) * horiz);
    cam.lookAt(x, 0, z);
  }

  update(game, dt, aspect, shaking) {
    this.time += dt;
    const w = this.want;
    const R = Math.max(MIN_FRAME, arenaRadius(game.tiles ?? []));
    let rate = 2.2;
    const saucers = (game.saucers ?? []).filter((s) => s.alive);
    if (game.phase === "countdown") {
      // Swoop: from high and round to one side, down into the fight view, by GO.
      const k = Math.min(1, game.timer / SWOOP);
      const e = k * k * (3 - 2 * k);
      const side = game.round % 2 ? 1 : -1;
      w.x = 0; w.z = 0;
      w.yaw = side * (1 - e) * 1.9;
      w.pitch = 0.3 + (PLAY_PITCH - 0.3) * e; // starts low enough to see the sky
      w.dist = this.fit(0, 0, R, PLAY_PITCH, 0, aspect, 0.95) * (1.5 - 0.5 * e);
      rate = game.timer > SWOOP ? 6 : 30; // follow the swoop closely; it is already smooth
      if (game.timer > COUNTDOWN - 0.4) rate = 6;
    } else if (game.phase === "fight") {
      // Frame the saucers on the floor (and falling ones, so a fall stays in the picture) with room
      // round them to see the edge coming; never more than the arena that's left.
      let minX = Infinity, maxX = -Infinity, minZ = Infinity, maxZ = -Infinity;
      for (const s of saucers) {
        minX = Math.min(minX, s.x); maxX = Math.max(maxX, s.x);
        minZ = Math.min(minZ, s.z); maxZ = Math.max(maxZ, s.z);
      }
      if (!saucers.length) { minX = maxX = minZ = maxZ = 0; }
      const cx = (minX + maxX) / 2, cz = (minZ + maxZ) / 2;
      const r = Math.min(R, Math.max(MIN_FRAME, Math.hypot(maxX - minX, maxZ - minZ) / 2 + EDGE_ROOM));
      // Keep the action in the middle (a little toward the arena's middle, where the floor is).
      w.x = cx * 0.8;
      w.z = cz * 0.8;
      w.yaw = 0;
      w.pitch = PLAY_PITCH;
      w.dist = this.fit(w.x, w.z, r, PLAY_PITCH, 0, aspect);
      rate = 1.2;
    } else if (game.phase === "roundOver") {
      // Circle the winner (or the empty arena after a draw).
      const s = saucers.find((x) => x.pid === game.roundWinner && !x.falling);
      this.orbit += dt * 0.35;
      w.x = s ? s.x : 0;
      w.z = s ? s.z : 0;
      w.dist = s ? 6.5 : this.fit(0, 0, R, 0.7, w.yaw, aspect);
      w.pitch = s ? 0.36 : 0.7;
      w.yaw = Math.sin(this.orbit) * 0.7;
      rate = 1.4;
    } else {
      // Lobby and results: a slow drift round the whole arena.
      this.orbit += dt * 0.08;
      w.x = 0; w.z = 0;
      w.dist = this.fit(0, 0, R + 1.5, 0.55, this.orbit, aspect);
      w.pitch = 0.55;
      w.yaw = this.orbit;
      rate = 1;
    }
    if (game.phase !== "roundOver" && game.phase !== "lobby" && game.phase !== "results") this.orbit = 0;

    const c = this.cur;
    const k = this.fresh ? 1 : damp(rate, dt);
    this.fresh = false;
    c.x += (w.x - c.x) * k;
    c.z += (w.z - c.z) * k;
    c.dist += (w.dist - c.dist) * k;
    c.pitch += (w.pitch - c.pitch) * k;
    let dy = w.yaw - c.yaw;
    dy = Math.atan2(Math.sin(dy), Math.cos(dy));
    c.yaw += dy * k;

    const cam = this.camera;
    this.place(cam, c.x, c.z, c.dist, c.pitch, c.yaw);
    // Look at saucer height when close in (the winner), at the floor when framing the arena.
    this.center.set(c.x, Math.max(0, Math.min(0.4, (12 - c.dist) * 0.08)), c.z);
    this.shakeAmt = Math.max(0, this.shakeAmt - dt * 2.2);
    if (shaking && this.shakeAmt > 0) {
      const a = this.shakeAmt * this.shakeAmt * 0.35;
      const t = this.time * 47;
      cam.position.x += Math.sin(t) * a;
      cam.position.y += Math.sin(t * 1.31 + 1) * a;
      this.center.x += Math.sin(t * 0.87 + 2) * a * 0.5;
    }
    cam.lookAt(this.center);
    cam.aspect = aspect;
    cam.updateProjectionMatrix();
  }
}
