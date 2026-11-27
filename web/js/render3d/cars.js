// The cars: a realistic concept car (glTF) in each player's colour, or a simpler car built in
// code while it loads (and on low graphics). Body roll, pitch, brake lights, boost flames,
// shields, headlights at night and a name tag above each car. Only draws: reads the race.
import * as THREE from "three";
import { COLORS, playerNumber } from "../sim/constants.js";
import { canvasTex, blobTex, clamp, damp, angleLerp } from "./util.js";

export const CAR_LENGTH = 4.6; // metres
// What a player's car pick changes in 3D: the paint finish.
const FINISHES = [
  { metalness: 0.55, roughness: 0.3, clearcoat: 1 }, // metallic
  { metalness: 0.1, roughness: 0.55, clearcoat: 0.2 }, // matte
  { metalness: 0.35, roughness: 0.18, clearcoat: 1, sheen: 1 }, // pearl
  { metalness: 0.8, roughness: 0.22, clearcoat: 0.6 }, // satin metal
  { metalness: 0.2, roughness: 0.12, clearcoat: 1 }, // gloss
];
export const LABEL_LAYER = 2; // name tags use layers 2…9 (one per car) so a car's own view can hide it

const contactTex = () => canvasTex(128, 64, (g) => {
  const rg = g.createRadialGradient(64, 32, 4, 64, 32, 62);
  rg.addColorStop(0, "rgba(0,0,0,.7)");
  rg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 128, 64);
});
let shared = null;
function sharedParts() {
  if (shared) return shared;
  shared = {
    contact: contactTex(),
    flame: blobTex("255,150,60", 0.95),
    beam: canvasTex(256, 96, (g) => {
      const lg = g.createLinearGradient(0, 0, 256, 0);
      lg.addColorStop(0, "rgba(255,244,225,.45)");
      lg.addColorStop(0.6, "rgba(255,244,225,.12)");
      lg.addColorStop(1, "rgba(255,244,225,0)");
      g.filter = "blur(10px)";
      g.fillStyle = lg;
      g.beginPath(); g.moveTo(0, 40); g.lineTo(256, 8); g.lineTo(256, 88); g.lineTo(0, 56); g.fill();
    }),
  };
  return shared;
}

// A simple car shape made in code: shown until the real model loads, and on low graphics.
function simpleCar(paint) {
  const body = new THREE.Group();
  const s = new THREE.Shape();
  s.moveTo(-2.25, 0.32); s.lineTo(2.1, 0.32); s.quadraticCurveTo(2.35, 0.35, 2.32, 0.6); s.quadraticCurveTo(2.2, 0.82, 1.2, 0.9);
  s.lineTo(-1.9, 0.98); s.quadraticCurveTo(-2.3, 0.95, -2.3, 0.65); s.lineTo(-2.25, 0.32);
  const lower = new THREE.ExtrudeGeometry(s, { depth: 1.72, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 3, curveSegments: 12 });
  lower.translate(0, 0, -0.86);
  const lm = new THREE.Mesh(lower, paint);
  lm.castShadow = true;
  body.add(lm);
  const c = new THREE.Shape();
  c.moveTo(-1.55, 0.92); c.lineTo(0.95, 0.92); c.quadraticCurveTo(0.35, 1.32, -0.15, 1.36); c.lineTo(-0.95, 1.34); c.quadraticCurveTo(-1.5, 1.2, -1.55, 0.92);
  const cabin = new THREE.ExtrudeGeometry(c, { depth: 1.36, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 2 });
  cabin.translate(0, 0, -0.68);
  const cm = new THREE.Mesh(cabin, new THREE.MeshPhysicalMaterial({ color: 0x0a0f1a, roughness: 0.05, metalness: 0.2, clearcoat: 1 }));
  cm.castShadow = true;
  body.add(cm);
  const tail = new THREE.MeshBasicMaterial({ color: 0x661018 });
  const tl = new THREE.Mesh(new THREE.BoxGeometry(0.06, 0.07, 1.7), tail);
  tl.position.set(-2.38, 0.82, 0);
  body.add(tl);
  const tyreM = new THREE.MeshStandardMaterial({ color: 0x111113, roughness: 0.85 });
  const rimM = new THREE.MeshStandardMaterial({ color: 0xcfd3da, metalness: 1, roughness: 0.25 });
  const wheels = [];
  for (const [x, sd] of [[1.42, 1], [1.42, -1], [-1.38, 1], [-1.38, -1]]) {
    const pivot = new THREE.Group();
    pivot.position.set(x, 0.36, sd * 0.9);
    const spin = new THREE.Group();
    pivot.add(spin);
    const ty = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.3, 18), tyreM);
    ty.rotation.x = Math.PI / 2;
    ty.castShadow = true;
    spin.add(ty);
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.31, 10), rimM);
    rim.rotation.x = Math.PI / 2;
    spin.add(rim);
    body.add(pivot);
    wheels.push({ pivot, spin, front: x > 0 });
  }
  return { body, wheels, brakeMats: [tail] };
}

function nameTag(car) {
  const text = `#${playerNumber(car.color)} ${car.name}`;
  const tex = canvasTex(512, 96, (g, w, h) => {
    g.font = "700 52px 'Atkinson Hyperlegible', system-ui, sans-serif";
    const tw = Math.min(w - 8, g.measureText(text).width + 44);
    g.fillStyle = "rgba(8,10,22,.72)";
    g.beginPath();
    g.roundRect((w - tw) / 2, 10, tw, 76, 38);
    g.fill();
    g.fillStyle = COLORS[car.color % COLORS.length];
    g.fillRect((w - tw) / 2 + 24, 76, tw - 48, 6);
    g.fillStyle = "#fff";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(text, w / 2, 50, w - 40);
  });
  // A fixed size on screen (not in the world), so a car right next to the camera doesn't get
  // a giant label and a far one stays readable.
  const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, depthTest: false, transparent: true, sizeAttenuation: false }));
  sp.scale.set(0.16, 0.03, 1);
  sp.renderOrder = 10;
  sp.userData.text = text;
  return sp;
}

class CarView {
  constructor(car, slot, scene, look) {
    this.slot = slot;
    this.scene = scene;
    this.look = look;
    this.root = new THREE.Group(); // at the car, turned to face its heading
    this.tilt = new THREE.Group(); // body roll and pitch
    this.root.add(this.tilt);
    scene.add(this.root);
    this.paint = new THREE.MeshPhysicalMaterial({ color: 0xffffff });
    this.setPaint(car);
    const s = sharedParts();
    const contact = new THREE.Mesh(new THREE.PlaneGeometry(5, 2.4), new THREE.MeshBasicMaterial({ map: s.contact, transparent: true, depthWrite: false }));
    contact.rotation.x = -Math.PI / 2;
    contact.position.y = 0.04;
    this.root.add(contact);
    this.beam = new THREE.Mesh(new THREE.PlaneGeometry(16, 6), new THREE.MeshBasicMaterial({ map: s.beam, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0 }));
    this.beam.rotation.x = -Math.PI / 2;
    this.beam.position.set(10.2, 0.06, 0);
    this.root.add(this.beam);
    this.flames = [-0.5, 0.5].map((z) => {
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: s.flame, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      f.position.set(-2.5, 0.45, z);
      f.visible = false;
      this.root.add(f);
      return f;
    });
    this.shield = new THREE.Mesh(new THREE.SphereGeometry(3.1, 24, 16), new THREE.MeshPhysicalMaterial({
      color: 0x63c3f2, transparent: true, opacity: 0.22, roughness: 0.05, metalness: 0, emissive: 0x2a7fff, emissiveIntensity: 0.6, depthWrite: false,
    }));
    this.shield.scale.set(1, 0.6, 0.75);
    this.shield.position.y = 0.8;
    this.shield.visible = false;
    this.root.add(this.shield);
    this.tag = nameTag(car);
    this.tag.layers.set(LABEL_LAYER + slot);
    scene.add(this.tag);
    this.useSimple();
    // Visual state that eases over time.
    this.yaw = car.a;
    this.prevA = car.a;
    this.prevV = car.v;
    this.roll = 0;
    this.pitch = 0;
    this.steer = 0;
    this.spin = 0;
    this.bump = 0;
    this.braking = false;
  }

  setPaint(car) {
    const color = new THREE.Color(COLORS[car.color % COLORS.length]);
    this.paint.color.copy(color);
    Object.assign(this.paint, FINISHES[(car.model ?? 0) % FINISHES.length]);
    this.paint.sheenColor = color;
    this.paint.needsUpdate = true;
    this.skin = `${car.color}:${car.model}`;
  }

  useSimple() {
    this.model?.removeFromParent();
    const m = simpleCar(this.paint);
    this.model = m.body;
    this.wheels = m.wheels;
    this.brakeMats = m.brakeMats;
    this.tilt.add(this.model);
    this.real = false;
  }

  useReal(src) {
    this.model?.removeFromParent();
    const model = src.clone(true);
    const box = new THREE.Box3().setFromObject(src);
    const scale = CAR_LENGTH / (box.max.z - box.min.z);
    const brake = [];
    model.traverse((o) => {
      if (!o.isMesh) return;
      o.castShadow = true;
      o.receiveShadow = true;
      const n = o.material?.name || "";
      if (n.startsWith("Paint 1")) o.material = this.paint;
      else if (n === "Brakelight") { o.material = o.material.clone(); brake.push(o.material); }
    });
    model.scale.setScalar(scale);
    model.rotation.y = Math.PI / 2; // the model faces +Z; our cars face +X
    model.position.y = -box.min.y * scale;
    const holder = new THREE.Group();
    holder.add(model);
    this.model = holder;
    this.wheels = [];
    this.brakeMats = brake;
    this.tilt.add(holder);
    this.real = true;
  }

  // pose: { x, y, z (metres), a (heading, radians) }; car: the sim car; dt: seconds.
  update(car, pose, dt) {
    if (`${car.color}:${car.model}` !== this.skin) this.setPaint(car);
    if (this.tag.userData.text !== `#${playerNumber(car.color)} ${car.name}`) {
      this.tag.removeFromParent();
      this.tag.material.map.dispose();
      this.tag = nameTag(car);
      this.tag.layers.set(LABEL_LAYER + this.slot);
      this.scene.add(this.tag);
    }
    // Turning rate and acceleration give the body its lean, the wheels their angle and the brake lights.
    const yawRate = dt > 0 ? angleLerp(this.prevA, pose.a, 1) - this.prevA : 0;
    const turn = dt > 0 ? clamp(yawRate / dt, -3, 3) : 0;
    this.prevA = pose.a;
    const accel = dt > 0 ? (car.v - this.prevV) / dt : 0;
    this.prevV = car.v;
    const spinning = car.spin > 0;
    this.steer += (clamp(turn * 0.25, -0.5, 0.5) - this.steer) * damp(10, dt);
    this.roll += (clamp(turn * Math.min(1, Math.abs(car.v) / 300) * 0.05, -0.09, 0.09) - this.roll) * damp(6, dt);
    this.pitch += (clamp(accel * 0.00012, -0.05, 0.04) - this.pitch) * damp(5, dt);
    this.braking = accel < -150 || (car.v < 0 && car.v > -100);
    this.bump = Math.max(0, this.bump - dt * 4);

    this.root.position.set(pose.x, pose.y, pose.z);
    this.root.rotation.set(0, -pose.a, 0);
    this.tilt.rotation.set(this.roll + Math.sin(this.bump * 20) * this.bump * 0.04, 0, this.pitch);
    this.root.visible = true;
    for (const w of this.wheels) {
      w.spin.rotation.z -= (car.v * 0.15 / 0.36) * dt;
      if (w.front) w.pivot.rotation.y = spinning ? 0 : this.steer;
    }
    const night = this.look.night || this.look.rain;
    for (const m of this.brakeMats) {
      if (m.isMeshBasicMaterial) m.color.set(this.braking ? 0xff2030 : night ? 0x8a1018 : 0x661018);
      else m.emissiveIntensity = this.braking ? 8 : night ? 3 : 1;
    }
    const boosting = car.boostLeft > 0;
    for (const f of this.flames) {
      f.visible = boosting;
      if (boosting) { const k = 0.6 + Math.random() * 0.5; f.scale.set(k * 1.6, k, 1); }
    }
    this.shield.visible = car.shield > 0;
    if (this.shield.visible) this.shield.rotation.y += dt * 2;
    this.beam.material.opacity = this.look.night ? 0.6 : this.look.rain ? 0.3 : 0;
    this.tag.position.set(pose.x, pose.y + 2.6, pose.z);
    this.tag.material.opacity = car.connected === false ? 0.35 : 1;
  }

  destroy() {
    this.root.removeFromParent();
    this.tag.removeFromParent();
    this.tag.material.map.dispose();
  }
}

export class CarLayer {
  constructor(scene, look) {
    this.scene = scene;
    this.look = look;
    this.views = new Map(); // pid -> CarView
    this.real = null; // the loaded car model, once it's here
    this.useReal = true; // false on low graphics: the simple car is much lighter to draw
  }

  setModel(src) {
    this.real = src;
    this.refreshModels();
  }

  setLow(low) {
    this.useReal = !low;
    this.refreshModels();
  }

  refreshModels() {
    for (const v of this.views.values()) {
      const want = !!(this.real && this.useReal);
      if (want && !v.real) v.useReal(this.real);
      else if (!want && v.real) v.useSimple();
    }
  }

  // Slot numbers (0..7) for name-tag layers: stable for each car while it exists.
  freeSlot() {
    const used = new Set([...this.views.values()].map((v) => v.slot));
    let s = 0;
    while (used.has(s)) s++;
    return s % 8;
  }

  update(race, poses, dt, events) {
    for (const ev of events) {
      if (ev.kind !== "bump" && ev.kind !== "wall") continue;
      for (const pid of [ev.pid, ev.other]) { const v = this.views.get(pid); if (v) v.bump = 1; }
    }
    for (const [pid, v] of this.views) {
      if (!race.cars.has(pid)) { v.destroy(); this.views.delete(pid); }
    }
    for (const car of race.cars.values()) {
      let v = this.views.get(car.pid);
      if (!v) {
        v = new CarView(car, this.freeSlot(), this.scene, this.look);
        if (this.real && this.useReal) v.useReal(this.real);
        this.views.set(car.pid, v);
      }
      v.update(car, poses.get(car.pid), dt);
    }
  }

  slotOf(pid) {
    return this.views.get(pid)?.slot ?? -1;
  }
}
