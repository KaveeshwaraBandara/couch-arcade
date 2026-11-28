// The obstacles on the holes, drawn exactly where (and when) the ball meets them: tiki spinners
// turning on the hole's clock, crates carried to and fro by crabs, rubber bumpers that squash when
// hit, boulders, and bamboo pipes (a mouth in the felt at each end, the pipe itself arching over
// the gap between). Only the hole being played follows the game's clock; the others idle along.
import * as THREE from "three";
import { rand } from "../../../render3d/util.js";
import { textures } from "./textures.js";
import { holeOffset, holes, GROUND_Y } from "./layout.js";
import { spinnerAt, sliderAt, pipeExit, SPINNER_T, HUB_R } from "../sim/parts.js";
import { groundAt, heightAt } from "../sim/course.js";
import { PIPE_RADIUS } from "../constants.js";

const BAR_H = 0.12;
const CRATE_H = 0.3;
const BUMPER_H = 0.2;

export class PartViews {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const t = textures();
    this.mats = {
      tiki: new THREE.MeshStandardMaterial({ map: t.tiki, roughness: 0.75 }),
      bar: new THREE.MeshStandardMaterial({ map: t.bar, roughness: 0.6 }),
      crate: new THREE.MeshStandardMaterial({ map: t.crate, roughness: 0.8 }),
      rubber: new THREE.MeshStandardMaterial({ map: t.rubber, roughness: 0.55 }),
      cap: new THREE.MeshStandardMaterial({ color: 0xf4f0e6, roughness: 0.5 }),
      rock: new THREE.MeshStandardMaterial({ color: 0x8b8178, roughness: 0.9, flatShading: true }),
      bamboo: new THREE.MeshStandardMaterial({ map: t.bamboo, roughness: 0.55 }),
      hole: new THREE.MeshBasicMaterial({ color: 0x0b0d0a }),
      crab: new THREE.MeshStandardMaterial({ color: 0xe0532f, roughness: 0.45 }),
      eye: new THREE.MeshStandardMaterial({ color: 0x111111, roughness: 0.2 }),
      white: new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.3 }),
      rail: new THREE.MeshStandardMaterial({ color: 0x6d6a66, metalness: 0.6, roughness: 0.4 }),
      arrow: new THREE.MeshBasicMaterial({ color: 0xf6c945, transparent: true, opacity: 0.85 }),
    };
    this.spinners = [];
    this.sliders = [];
    this.bumpers = new Map(); // `${hole}:${part}` → { mesh, squash }
    this.list = holes();
    this.list.forEach((hole, n) => {
      const o = holeOffset(n);
      for (const p of hole.parts) this.make(hole, n, o, p);
    });
    this.idle = 0;
  }

  make(hole, n, o, p) {
    const m = this.mats;
    const shadow = (obj) => { obj.traverse((c) => { if (c.isMesh) { c.castShadow = true; c.receiveShadow = true; } }); return obj; };
    if (p.type === "spinner") {
      const root = new THREE.Group();
      root.position.set(p.x + o.x, p.y, p.z + o.z);
      const post = new THREE.Mesh(new THREE.CylinderGeometry(HUB_R, HUB_R * 1.12, 0.62, 18), m.tiki);
      post.position.y = 0.31;
      post.rotation.y = Math.PI; // the face (the middle of the texture) looks south, at the players
      const hat = new THREE.Mesh(new THREE.CylinderGeometry(HUB_R * 0.6, HUB_R * 1.35, 0.1, 18), m.bar);
      hat.position.y = 0.67;
      const bar = new THREE.Mesh(new THREE.BoxGeometry(p.arm * 2, BAR_H, SPINNER_T * 2), m.bar);
      bar.position.y = BAR_H / 2 + 0.005;
      const spin = new THREE.Group();
      spin.add(bar);
      root.add(post, hat, spin);
      this.group.add(shadow(root));
      this.spinners.push({ n, p, spin });
    } else if (p.type === "slider") {
      // A crate on a crab's back: the crate is the part the ball hits (exactly the slider's box),
      // the crab's eyes peek over the top and its legs scuttle underneath.
      const [w, d] = p.size;
      const root = new THREE.Group();
      const crate = new THREE.Mesh(new THREE.BoxGeometry(w, CRATE_H, d), m.crate);
      crate.position.y = CRATE_H / 2 + 0.04;
      root.add(crate);
      const legs = new THREE.Group();
      const legGeo = new THREE.CylinderGeometry(0.018, 0.012, 0.16, 5);
      for (const sx of [-1, 1]) {
        for (let i = 0; i < 3; i++) {
          const leg = new THREE.Mesh(legGeo, m.crab);
          leg.position.set(sx * (w / 2 - 0.02), 0.05, (i - 1) * d * 0.3);
          leg.rotation.z = sx * 0.9;
          leg.userData = { sx, i };
          legs.add(leg);
        }
      }
      root.add(legs);
      for (const sx of [-1, 1]) {
        const stalk = new THREE.Mesh(new THREE.CylinderGeometry(0.014, 0.014, 0.12, 5), m.crab);
        stalk.position.set(sx * 0.07, CRATE_H + 0.1, d / 2 - 0.08);
        const eye = new THREE.Mesh(new THREE.SphereGeometry(0.035, 10, 8), m.white);
        eye.position.set(sx * 0.07, CRATE_H + 0.17, d / 2 - 0.08);
        const pupil = new THREE.Mesh(new THREE.SphereGeometry(0.018, 8, 6), m.eye);
        pupil.position.set(sx * 0.07, CRATE_H + 0.175, d / 2 - 0.052);
        const claw = new THREE.Mesh(new THREE.SphereGeometry(0.06, 10, 8), m.crab);
        claw.scale.set(1, 0.6, 1.4);
        claw.position.set(sx * (w / 2 - 0.08), CRATE_H + 0.07, d / 2 - 0.02);
        root.add(stalk, eye, pupil, claw);
      }
      this.group.add(shadow(root));
      // Two little rails along the crab's track.
      const len = Math.hypot(p.b.x - p.a.x, p.b.z - p.a.z) + d;
      const along = Math.abs(p.b.z - p.a.z) > Math.abs(p.b.x - p.a.x);
      for (const s of [-1, 1]) {
        const rail = new THREE.Mesh(new THREE.BoxGeometry(along ? 0.025 : len, 0.012, along ? len : 0.025), m.rail);
        rail.position.set((p.a.x + p.b.x) / 2 + o.x + (along ? s * w * 0.3 : 0), p.y + 0.006, (p.a.z + p.b.z) / 2 + o.z + (along ? 0 : s * d * 0.3));
        rail.receiveShadow = true;
        this.group.add(rail);
      }
      this.sliders.push({ n, p, root, legs, o, last: null });
    } else if (p.type === "bumper") {
      const root = new THREE.Group();
      root.position.set(p.x + o.x, p.y, p.z + o.z);
      // A rubber ring (red, with a white band round it), a red top and a white dome in the middle.
      const body = new THREE.Mesh(new THREE.CylinderGeometry(p.r, p.r, BUMPER_H, 28, 1, true), m.rubber);
      body.position.y = BUMPER_H / 2;
      const top = new THREE.Mesh(new THREE.CircleGeometry(p.r, 28).rotateX(-Math.PI / 2), m.crab);
      top.position.y = BUMPER_H;
      const cap = new THREE.Mesh(new THREE.SphereGeometry(p.r * 0.55, 20, 8, 0, Math.PI * 2, 0, Math.PI / 2), m.cap);
      cap.scale.y = 0.45;
      cap.position.y = BUMPER_H;
      root.add(body, top, cap);
      this.group.add(shadow(root));
      this.bumpers.set(`${n}:${p.id}`, { root, squash: 0 });
    } else if (p.type === "rock") {
      const geo = new THREE.DodecahedronGeometry(1, 1);
      const r = rand(n * 31 + p.id);
      const pos = geo.attributes.position;
      const seen = new Map();
      for (let i = 0; i < pos.count; i++) {
        const key = `${pos.getX(i).toFixed(3)},${pos.getY(i).toFixed(3)},${pos.getZ(i).toFixed(3)}`;
        if (!seen.has(key)) seen.set(key, 0.9 + r() * 0.12);
        const k = seen.get(key);
        pos.setXYZ(i, pos.getX(i) * k, Math.max(-0.2, pos.getY(i)) * k, pos.getZ(i) * k);
      }
      geo.computeVertexNormals();
      const rock = new THREE.Mesh(geo, m.rock);
      rock.scale.set(p.r, p.r * 0.85, p.r);
      rock.position.set(p.x + o.x, p.y + p.r * 0.15, p.z + o.z);
      rock.rotation.y = r() * 6;
      this.group.add(shadow(rock));
    } else if (p.type === "pipe") {
      this.pipe(hole, o, p);
    }
  }

  // A bamboo pipe: a dark mouth with a bamboo collar at each end (an arrow on the felt shows which
  // way the ball comes out), and the pipe arching over the lawn where it crosses a gap.
  pipe(hole, o, p) {
    const m = this.mats;
    for (const end of [p.a, p.b]) {
      const y = heightAt(hole, end.x, end.z);
      const mouth = new THREE.Mesh(new THREE.CircleGeometry(PIPE_RADIUS, 28).rotateX(-Math.PI / 2), m.hole);
      mouth.position.set(end.x + o.x, y + 0.003, end.z + o.z);
      const collar = new THREE.Mesh(new THREE.TorusGeometry(PIPE_RADIUS + 0.012, 0.024, 8, 28).rotateX(Math.PI / 2), m.bamboo);
      collar.position.set(end.x + o.x, y + 0.006, end.z + o.z);
      collar.scale.y = 0.4;
      collar.receiveShadow = true;
      this.group.add(mouth, collar);
    }
    const { dx, dz } = pipeExit(p);
    const shape = new THREE.Shape();
    shape.moveTo(0, 0.16);
    shape.lineTo(0.1, 0);
    shape.lineTo(0.035, 0);
    shape.lineTo(0.035, -0.12);
    shape.lineTo(-0.035, -0.12);
    shape.lineTo(-0.035, 0);
    shape.lineTo(-0.1, 0);
    shape.closePath();
    const arrow = new THREE.Mesh(new THREE.ShapeGeometry(shape).rotateX(-Math.PI / 2), m.arrow);
    const ax = p.b.x + dx * (PIPE_RADIUS + 0.32), az = p.b.z + dz * (PIPE_RADIUS + 0.32);
    arrow.position.set(ax + o.x, heightAt(hole, ax, az) + 0.004, az + o.z);
    arrow.rotation.y = -Math.atan2(dx, -dz);
    this.group.add(arrow);

    // Where the straight line between the ends crosses open lawn, the pipe comes up out of the
    // ground in an arch; over felt it stays underground.
    const len = Math.hypot(p.b.x - p.a.x, p.b.z - p.a.z);
    let s0 = -1, s1 = -1;
    for (let i = 0; i <= 60; i++) {
      const s = i / 60;
      const x = p.a.x + (p.b.x - p.a.x) * s, z = p.a.z + (p.b.z - p.a.z) * s;
      const clear = [[0, 0], [0.3, 0], [-0.3, 0], [0, 0.3], [0, -0.3]].every(([ex, ez]) => groundAt(hole, x + ex, z + ez).kind === "void");
      if (clear) { if (s0 < 0) s0 = s; s1 = s; }
    }
    if (s0 < 0 || (s1 - s0) * len < 0.8) return;
    const pts = [];
    for (let i = 0; i <= 12; i++) {
      const k = i / 12, s = s0 + (s1 - s0) * k;
      const lift = Math.sin(Math.PI * k);
      pts.push(new THREE.Vector3(p.a.x + (p.b.x - p.a.x) * s + o.x, GROUND_Y - 0.12 + lift * 0.62, p.a.z + (p.b.z - p.a.z) * s + o.z));
    }
    const tube = new THREE.Mesh(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts), 40, 0.085, 12), m.bamboo);
    tube.castShadow = tube.receiveShadow = true;
    this.group.add(tube);
    // Bamboo joints along it.
    const curve = new THREE.CatmullRomCurve3(pts);
    for (let i = 1; i < 6; i++) {
      const k = i / 6;
      const at = curve.getPoint(k), tan = curve.getTangent(k);
      const ring = new THREE.Mesh(new THREE.TorusGeometry(0.088, 0.012, 6, 16), m.bamboo);
      ring.position.copy(at);
      ring.lookAt(at.clone().add(tan));
      this.group.add(ring);
    }
  }

  // A bumper was hit: it squashes and springs back.
  hit(holeIndex, partId, power) {
    const b = this.bumpers.get(`${holeIndex}:${partId}`);
    if (b) b.squash = Math.min(1, b.squash + 0.4 + power);
  }

  // `current`: which hole is being played (its parts follow `holeTime`), or -1.
  update(dt, current, holeTime) {
    this.idle += dt;
    for (const s of this.spinners) {
      const t = s.n === current ? holeTime : this.idle;
      const a = spinnerAt(s.p, t).angle;
      s.spin.rotation.y = Math.PI / 2 - a;
    }
    for (const s of this.sliders) {
      const t = s.n === current ? holeTime : this.idle;
      const at = sliderAt(s.p, t);
      s.root.position.set(at.x + s.o.x, s.p.y, at.z + s.o.z);
      // Legs scuttle as fast as the crab moves.
      const speed = Math.hypot(at.vx, at.vz);
      s.phase = (s.phase ?? 0) + speed * dt * 18;
      for (const leg of s.legs.children) {
        const { sx, i } = leg.userData;
        leg.rotation.x = Math.sin(s.phase + i * 2.1 + (sx > 0 ? 1 : 0)) * 0.5;
      }
    }
    for (const b of this.bumpers.values()) {
      if (b.squash <= 0) continue;
      b.squash = Math.max(0, b.squash - dt * 4);
      const wob = Math.sin(b.squash * 14) * b.squash * 0.12;
      b.root.scale.set(1 + wob, 1 - wob * 1.2, 1 + wob);
    }
  }
}
