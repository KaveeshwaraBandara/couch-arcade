// The camera: a TV-style director for bowling. Behind the bowler while they line up; riding
// behind the ball down the lane, then holding just short of the pins for the crash; easing in on
// what's left standing (or, after a strike or spare, cutting to the score monitor's celebration);
// gliding round the pins in the lobby and on the results.
import * as THREE from "three";
import { M, HEAD } from "./units.js";
import { MONITOR } from "./alley.js";
import { AIM_RANGE } from "../constants.js";

export const CUT_TO_MONITOR = 0.7; // seconds of pin action before a strike's cut to the monitor
const smoothstep = (a, b, x) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

export class Director {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(48, 16 / 9, 0.05, 120);
    this.camera.layers.enable(1); // also sees the lanes (which aren't in their own reflection)
    this.pos = new THREE.Vector3(0, 0.9, HEAD + 5);
    this.look = new THREE.Vector3(0, 0.25, HEAD);
    this.wantPos = new THREE.Vector3();
    this.wantLook = new THREE.Vector3();
    this.time = 0;
    this.phaseTime = 0;
    this.phase = "";
    this.trauma = 0;
    this.fov = 48;
    this.cut = true; // jump straight to the next shot (first frame)
  }

  shake(amount) {
    this.trauma = Math.min(1, this.trauma + amount);
  }

  update(game, dt, shakeOn = true) {
    this.time += dt;
    if (game.phase !== this.phase) { this.phase = game.phase; this.phaseTime = 0; this.shot = ""; }
    this.phaseTime += dt;
    const P = this.wantPos, L = this.wantLook;
    let rate = 2.5, fov = 48;
    const aimX = game.aim * AIM_RANGE * M;
    switch (game.phase) {
      case "intro":
      case "aim": {
        // Behind and above the bowler's ball, looking down the lane past the arrows.
        P.set(aimX * 0.8, 1.05, 3.6);
        L.set(aimX * 0.2, 0.05, -15);
        rate = game.phase === "intro" && this.phaseTime < 0.2 ? 1.5 : 2.4;
        fov = 46;
        break;
      }
      case "rolling": {
        const b = game.ball;
        if (!b) break;
        const bz = -b.z * M, bx = b.x * M;
        // Ride behind the ball, then stop short of the pins and let it go in.
        const stop = HEAD + 3.3;
        const z = Math.max(bz + 1.7, stop);
        const near = smoothstep(-8, stop + 1.7, bz);
        P.set(bx * (1 - near) * 0.8, 0.48 + near * 0.12, z);
        L.set(bx * (1 - near) * 0.6, 0.12 + near * 0.08, Math.max(bz - 6, HEAD - 0.6));
        rate = 7;
        fov = 44 - near * 6;
        break;
      }
      case "score": {
        const mark = game.last?.mark;
        if ((mark === "X" || mark === "/") && this.phaseTime >= CUT_TO_MONITOR) {
          // A strike or spare: cut to the monitor over the lane as it celebrates.
          if (this.shot !== "monitor") { this.shot = "monitor"; this.cut = true; }
          const m = MONITOR, d = this.phaseTime - CUT_TO_MONITOR; // a slow push in
          P.set(m.x + 0.6 - d * 0.12, m.y - 0.85, m.z + 2.9 - d * 0.3);
          L.set(m.x, m.y - 0.05, m.z);
          rate = 6;
          fov = 38;
          break;
        }
        // Ease in low on the deck (under the masking unit) at what's left standing.
        const k = smoothstep(0.2, 2.2, this.phaseTime);
        P.set(0, 0.6 + k * 0.1, HEAD + 3.3 - k * 0.9);
        L.set(0, 0.16, HEAD - 0.5);
        rate = 2.2;
        fov = 40;
        break;
      }
      default: {
        // Lobby and results: a slow glide round the pins under their lights.
        const t = this.time * 0.11;
        P.set(Math.sin(t) * 1.1, 0.42 + Math.sin(t * 0.7) * 0.18, HEAD + 2.6 + Math.cos(t) * 0.9);
        L.set(Math.sin(t) * 0.25, 0.22, HEAD - 0.5);
        rate = 1.2;
        fov = 42;
      }
    }
    const cut = this.cut;
    this.cut = false;
    const k = cut ? 1 : 1 - Math.exp(-dt * rate);
    this.pos.lerp(P, k);
    this.look.lerp(L, k);
    this.fov += (fov - this.fov) * (cut ? 1 : 1 - Math.exp(-dt * 3));
    const cam = this.camera;
    cam.position.copy(this.pos);
    // Screen shake: a quick jitter that dies away (impacts, strikes).
    this.trauma = Math.max(0, this.trauma - dt * 1.8);
    if (shakeOn && this.trauma > 0) {
      const a = this.trauma * this.trauma * 0.03;
      cam.position.x += (Math.random() * 2 - 1) * a;
      cam.position.y += (Math.random() * 2 - 1) * a;
    }
    cam.lookAt(this.look);
    if (Math.abs(cam.fov - this.fov) > 0.01) { cam.fov = this.fov; cam.updateProjectionMatrix(); }
  }
}
