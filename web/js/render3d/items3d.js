// Power-ups in 3D: glowing item boxes that spin and bob, oil slicks on the road, rockets with
// flame trails, and magnet beams between cars. (Shields are drawn with the cars.)
import * as THREE from "three";
import { toX, toZ, canvasTex, blobTex } from "./util.js";

let shared = null;
function parts() {
  if (shared) return shared;
  const q = canvasTex(128, 128, (g, w, h) => {
    const lg = g.createLinearGradient(0, 0, w, h);
    lg.addColorStop(0, "#ffd84a");
    lg.addColorStop(1, "#ff5fb0");
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = "rgba(255,255,255,.9)";
    g.lineWidth = 8;
    g.strokeRect(6, 6, w - 12, h - 12);
    g.fillStyle = "#fff";
    g.font = "800 84px 'Bricolage Grotesque', system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("?", w / 2, h / 2 + 4);
  });
  shared = {
    boxGeo: new THREE.BoxGeometry(1.3, 1.3, 1.3),
    boxMat: new THREE.MeshStandardMaterial({ map: q, emissiveMap: q, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.3, transparent: true, opacity: 0.92 }),
    oilMat: new THREE.MeshPhysicalMaterial({
      map: canvasTex(128, 128, (g) => {
        const rg = g.createRadialGradient(64, 64, 6, 64, 64, 62);
        rg.addColorStop(0, "rgba(5,5,8,.95)");
        rg.addColorStop(0.7, "rgba(20,10,40,.85)");
        rg.addColorStop(1, "rgba(0,0,0,0)");
        g.fillStyle = rg;
        g.fillRect(0, 0, 128, 128);
      }),
      transparent: true, roughness: 0.05, metalness: 0.3, clearcoat: 1, iridescence: 1, depthWrite: false,
    }),
    rocketGeo: new THREE.CylinderGeometry(0.22, 0.22, 1.5, 10).rotateZ(Math.PI / 2),
    rocketMat: new THREE.MeshStandardMaterial({ color: 0xe8eef5, metalness: 0.6, roughness: 0.3 }),
    flame: blobTex("255,140,40", 1),
  };
  return shared;
}

export class Items3D {
  constructor(scene, geo) {
    this.scene = scene;
    this.geo = geo;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.boxes = [];
    this.oils = [];
    this.rockets = [];
    this.time = 0;
    this.beam = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ color: 0xb98bff, transparent: true, opacity: 0.9 }));
    this.beam.frustumCulled = false;
    this.group.add(this.beam);
  }

  heightAt(x, y, layer) {
    return this.geo.height[this.geo.nearest(x, y, -1, layer)] ?? 0;
  }

  // Keeps `pool` the same length as `list`, making new objects with make().
  sync(pool, list, make) {
    while (pool.length < list.length) { const o = make(); this.group.add(o); pool.push(o); }
    for (let i = 0; i < pool.length; i++) pool[i].visible = i < list.length;
  }

  update(race, dt) {
    this.time += dt;
    const p = parts(), items = race.items;
    if (!items) return;
    this.sync(this.boxes, items.boxes, () => new THREE.Mesh(p.boxGeo, p.boxMat));
    items.boxes.forEach((b, i) => {
      const m = this.boxes[i];
      if (m.userData.h === undefined) m.userData.h = this.heightAt(b.x, b.y, b.layer ?? 0);
      const on = !(b.respawn > 0);
      m.userData.appear = on ? Math.min(1, (m.userData.appear ?? 1) + dt * 4) : 0;
      m.visible = m.userData.appear > 0;
      m.position.set(toX(b.x), m.userData.h + 1.1 + Math.sin(this.time * 3 + b.x) * 0.15, toZ(b.y));
      m.rotation.set(0.4, this.time * 1.6 + b.y, 0.2);
      m.scale.setScalar(m.userData.appear);
    });
    this.sync(this.oils, items.oils, () => {
      const m = new THREE.Mesh(new THREE.CircleGeometry(2.4, 24).rotateX(-Math.PI / 2), p.oilMat);
      m.renderOrder = 1;
      return m;
    });
    items.oils.forEach((o, i) => this.oils[i].position.set(toX(o.x), this.heightAt(o.x, o.y, o.layer ?? 0) + 0.06, toZ(o.y)));
    this.sync(this.rockets, items.rockets, () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(p.rocketGeo, p.rocketMat));
      const f = new THREE.Sprite(new THREE.SpriteMaterial({ map: p.flame, blending: THREE.AdditiveBlending, depthWrite: false, transparent: true }));
      f.position.x = -1.1;
      f.scale.set(1.6, 0.9, 1);
      g.add(f);
      return g;
    });
    items.rockets.forEach((r, i) => {
      const g = this.rockets[i];
      g.position.set(toX(r.x), this.heightAt(r.x, r.y, r.layer ?? 0) + 0.8, toZ(r.y));
      g.rotation.set(this.time * 10, -r.a, 0);
      g.children[1].scale.set(1.4 + Math.random() * 0.6, 0.9, 1);
    });
    // Magnet beams: a wobbly line from a car to the car it's pulling towards.
    const pts = [];
    for (const car of race.cars.values()) {
      const target = car.magnet > 0 && car.magnetTarget ? race.cars.get(car.magnetTarget) : null;
      if (!target) continue;
      const a = new THREE.Vector3(toX(car.x), 1, toZ(car.y)), b = new THREE.Vector3(toX(target.x), 1, toZ(target.y));
      let prev = a;
      for (let k = 1; k <= 10; k++) {
        const q = a.clone().lerp(b, k / 10);
        q.y += Math.sin(this.time * 30 + k) * 0.3 * (k < 10 ? 1 : 0);
        pts.push(prev, q);
        prev = q;
      }
    }
    this.beam.geometry.setFromPoints(pts);
  }

  dispose() {
    this.group.removeFromParent();
  }
}
