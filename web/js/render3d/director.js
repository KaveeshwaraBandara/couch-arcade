// The cameras. While racing, each player on this screen gets a view chasing their car: one player
// fills the screen, two share it top and bottom, three or four get a quarter each (split screen).
// With more players, or split screen off, one TV-style camera follows the pack. In the lobby and
// on the results, a slow cinematic flyover shows off the track.
import * as THREE from "three";
import { LABEL_LAYER } from "./cars.js";
import { damp, angleLerp, clamp } from "./util.js";

const SHAKY = new Set(["bump", "wall", "spinOut"]);
export const CAM_MODES = ["chase", "far", "hood"]; // a player's own camera, cycled with CAM

// Rectangles for n views on a w × h screen (CSS pixels).
export function splitLayout(n, w, h) {
  const W = Math.floor(w / 2), H = Math.floor(h / 2);
  if (n <= 1) return [{ x: 0, y: 0, w, h }];
  if (n === 2) return [{ x: 0, y: 0, w, h: H }, { x: 0, y: H, w, h: h - H }];
  return [
    { x: 0, y: 0, w: W, h: H }, { x: W, y: 0, w: w - W, h: H },
    { x: 0, y: H, w: W, h: h - H }, { x: W, y: H, w: w - W, h: h - H },
  ];
}

class ViewCam {
  constructor() {
    this.camera = new THREE.PerspectiveCamera(60, 1, 0.3, 3000);
    this.camera.layers.enableAll();
    this.pos = new THREE.Vector3();
    this.look = new THREE.Vector3();
    this.yaw = 0;
    this.fresh = true;
    this.shake = 0;
    this.orbit = 0;
  }

  hideTag(slot) {
    this.camera.layers.enableAll();
    if (slot >= 0) this.camera.layers.disable(LABEL_LAYER + slot);
  }

  place(wantPos, wantLook, fov, dt, { posRate = 7, lookRate = 12, snap = false } = {}) {
    if (this.fresh || snap) { this.pos.copy(wantPos); this.look.copy(wantLook); this.fresh = false; }
    this.pos.lerp(wantPos, damp(posRate, dt));
    this.look.lerp(wantLook, damp(lookRate, dt));
    const c = this.camera;
    c.position.copy(this.pos);
    if (this.shake > 0) {
      const a = this.shake * this.shake * 0.25;
      c.position.x += (Math.random() - 0.5) * a;
      c.position.y += (Math.random() - 0.5) * a;
    }
    this.shake = Math.max(0, this.shake - dt * 2.5);
    c.lookAt(this.look);
    c.fov += (fov - c.fov) * damp(4, dt);
  }
}

export class Director {
  constructor(geo) {
    this.geo = geo;
    this.cams = [new ViewCam()];
    this.split = true; // false: one camera for everyone
    this.modes = new Map(); // pid -> camera mode
    this.flyT = 0;
    this.pid = []; // which car each view follows
  }

  cycleMode(pid) {
    const m = CAM_MODES[(CAM_MODES.indexOf(this.modes.get(pid) ?? "chase") + 1) % CAM_MODES.length];
    this.modes.set(pid, m);
    return m;
  }

  // Human players (phones and keyboards) in a stable order: by colour, which is their number.
  followed(race) {
    return [...race.cars.values()].filter((c) => c.kind !== "bot" && !String(c.pid).startsWith("bot")).sort((a, b) => a.color - b.color);
  }

  // Works out this frame's views. poses: pid -> {x,y,z,a}. Returns [{ camera, x, y, w, h, pid }].
  frame(race, poses, dt, w, h, slotOf, events) {
    const racing = race.phase === "countdown" || race.phase === "racing";
    const humans = this.followed(race);
    let targets;
    if (!racing || !race.cars.size) targets = [null]; // flyover
    else if (!humans.length) targets = [{ pack: [...race.cars.values()] }]; // bots only: follow the pack
    else if (this.split && humans.length <= 4) targets = humans.map((c) => c);
    else targets = [{ pack: humans }];
    const rects = splitLayout(targets.length, w, h);
    if (targets.length === 3) { targets.push({ pack: [...race.cars.values()], wide: true }); rects.length = 4; }
    while (this.cams.length < targets.length) this.cams.push(new ViewCam());
    const views = [];
    for (let i = 0; i < targets.length; i++) {
      const cam = this.cams[i], t = targets[i];
      if (this.pid[i] !== (t?.pid ?? (t ? "pack" : "fly"))) { cam.fresh = true; this.pid[i] = t?.pid ?? (t ? "pack" : "fly"); }
      if (!t) this.flyover(cam, dt, race, poses);
      else if (t.pack) this.pack(cam, t.pack, poses, dt, t.wide);
      else this.chase(cam, t, poses.get(t.pid), dt);
      cam.hideTag(t && !t.pack ? slotOf(t.pid) : -1);
      if (t && !t.pack) {
        for (const ev of events) {
          if (SHAKY.has(ev.kind) && (ev.pid === t.pid || ev.other === t.pid)) cam.shake = Math.min(1, cam.shake + 0.35);
        }
      }
      views.push({ camera: cam.camera, ...rects[i], pid: t && !t.pack ? t.pid : null });
    }
    // The sun's shadow box follows the first view's car (or the middle of the track).
    const focus = views[0].pid ? poses.get(views[0].pid) : null;
    this.focus = focus ? new THREE.Vector3(focus.x, focus.y, focus.z) : this.cams[0].look.clone();
    return views;
  }

  chase(cam, car, pose, dt) {
    if (!pose) return;
    const mode = this.modes.get(car.pid) ?? "chase";
    // The camera turns with the car, a little behind it, so drifts show the car sliding sideways.
    cam.yaw = cam.fresh ? pose.a : angleLerp(cam.yaw, pose.a, damp(car.drifting ? 4 : 7, dt));
    const f = new THREE.Vector3(Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
    const p = new THREE.Vector3(pose.x, pose.y, pose.z);
    const k = clamp(Math.abs(car.v) / 520, 0, 1);
    const boost = car.boostLeft > 0 ? 6 : 0;
    if (car.finished) {
      // Finished: circle slowly round the car.
      cam.orbit += dt * 0.4;
      const o = new THREE.Vector3(Math.cos(cam.yaw + cam.orbit) * 9, 3.2, Math.sin(cam.yaw + cam.orbit) * 9);
      cam.place(p.clone().add(o), p.clone().add(new THREE.Vector3(0, 0.8, 0)), 50, dt, { posRate: 3 });
    } else if (mode === "hood") {
      cam.place(p.clone().addScaledVector(f, 1.0).add(new THREE.Vector3(0, 1.05, 0)), p.clone().addScaledVector(f, 30).add(new THREE.Vector3(0, 0.9, 0)), 72 + k * 12 + boost, dt, { snap: true });
    } else {
      const far = mode === "far" ? 1.6 : 1;
      cam.place(
        p.clone().addScaledVector(f, -(6.4 + k * 1.4) * far).add(new THREE.Vector3(0, (2.0 + k * 0.25) * far, 0)),
        p.clone().addScaledVector(f, 5).add(new THREE.Vector3(0, 1.1, 0)),
        58 + k * 14 + boost, dt,
        // Stay locked on (the turning lag comes from the smoothed yaw above), so the car never
        // drifts out of frame even when frames are slow.
        { posRate: 30, lookRate: 30 },
      );
    }
  }

  // One camera for a group of cars: behind and above their middle, pulled back to fit them all.
  pack(cam, cars, poses, dt, wide = false) {
    const ps = cars.map((c) => poses.get(c.pid)).filter(Boolean);
    if (!ps.length) return;
    const mid = new THREE.Vector3();
    let fx = 0, fz = 0;
    for (const p of ps) { mid.x += p.x; mid.y += p.y; mid.z += p.z; fx += Math.cos(p.a); fz += Math.sin(p.a); }
    mid.divideScalar(ps.length);
    let spread = 0;
    for (const p of ps) spread = Math.max(spread, Math.hypot(p.x - mid.x, p.z - mid.z));
    const dir = Math.atan2(fz, fx);
    cam.yaw = cam.fresh ? dir : angleLerp(cam.yaw, dir, damp(2, dt));
    const f = new THREE.Vector3(Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
    const back = clamp(14 + spread * 0.9, 14, wide ? 140 : 90) * (wide ? 1.4 : 1);
    cam.place(mid.clone().addScaledVector(f, -back).add(new THREE.Vector3(0, back * 0.55, 0)), mid.clone().addScaledVector(f, 6), 55, dt, { posRate: 2.5, lookRate: 4 });
  }

  // Lobby and results: glide along the track a few metres up, looking ahead and to the side.
  flyover(cam, dt, race, poses) {
    const g = this.geo;
    this.flyT += dt * 14; // metres per second along the road
    const i = Math.floor(this.flyT / g.seg) % g.n;
    const p = g.pts[i], t = g.tan[i], n = g.nrm[i];
    const winner = race.phase === "results" && race.finishOrder?.[0] ? poses.get(race.finishOrder[0]) : null;
    if (winner) {
      cam.orbit += dt * 0.25;
      const c = new THREE.Vector3(winner.x, winner.y, winner.z);
      cam.place(c.clone().add(new THREE.Vector3(Math.cos(cam.orbit) * 10, 3.5, Math.sin(cam.orbit) * 10)), c.clone().add(new THREE.Vector3(0, 1, 0)), 45, dt, { posRate: 2 });
      return;
    }
    const pos = p.clone().addScaledVector(n, g.half + 8).add(new THREE.Vector3(0, 9 + Math.sin(this.flyT * 0.01) * 4, 0));
    const ahead = g.pts[(i + Math.round(40 / g.seg)) % g.n];
    cam.place(pos, ahead.clone().addScaledVector(t, 0).add(new THREE.Vector3(0, 1, 0)), 55, dt, { posRate: 1.5, lookRate: 1.5 });
  }
}
