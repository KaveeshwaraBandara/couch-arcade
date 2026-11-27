// Effects: tyre smoke when drifting or sliding, spray in the rain, sparks on bumps, black skid
// marks on the asphalt, rain falling around each camera, and a burst of fireworks for the winner.
// Every effect draws from a fixed pool, so busy races never slow down (low graphics uses less).
import * as THREE from "three";
import { blobTex } from "./util.js";

const SMOKE = 160, SPARKS = 120, SKIDS = 1400, RAIN = 5000, FIREWORKS = 360;

export class Effects {
  constructor(scene) {
    this.scene = scene;
    this.low = false;
    // Smoke puffs (sprites).
    const smokeTex = blobTex("235,235,235", 0.55);
    this.smoke = [];
    for (let i = 0; i < SMOKE; i++) {
      const sp = new THREE.Sprite(new THREE.SpriteMaterial({ map: smokeTex, transparent: true, depthWrite: false, opacity: 0 }));
      sp.visible = false;
      scene.add(sp);
      this.smoke.push({ sp, life: 0, rise: 0.6 });
    }
    this.smokeI = 0;
    // Sparks: glowing points that fly out and fall.
    const sparkGeo = new THREE.BufferGeometry();
    this.sparkPos = new Float32Array(SPARKS * 3);
    sparkGeo.setAttribute("position", new THREE.BufferAttribute(this.sparkPos, 3));
    this.sparkPoints = new THREE.Points(sparkGeo, new THREE.PointsMaterial({ color: 0xffc070, size: 0.25, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.sparkPoints.frustumCulled = false;
    scene.add(this.sparkPoints);
    this.sparks = Array.from({ length: SPARKS }, () => ({ life: 0, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0 }));
    this.sparkI = 0;
    // Skid marks: dark quads laid on the road, oldest replaced first.
    const skidGeo = new THREE.BufferGeometry();
    this.skidPos = new Float32Array(SKIDS * 4 * 3);
    const idx = [];
    for (let i = 0; i < SKIDS; i++) { const a = i * 4; idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
    skidGeo.setAttribute("position", new THREE.BufferAttribute(this.skidPos, 3));
    skidGeo.setIndex(idx);
    this.skids = new THREE.Mesh(skidGeo, new THREE.MeshBasicMaterial({ color: 0x050505, transparent: true, opacity: 0.45, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2 }));
    this.skids.frustumCulled = false;
    scene.add(this.skids);
    this.skidI = 0;
    this.lastWheel = new Map(); // pid -> last skid mark positions of its rear wheels
    // Rain: falling streaks around the camera.
    const rainGeo = new THREE.BufferGeometry();
    this.rainPos = new Float32Array(RAIN * 6);
    this.rainSeed = Array.from({ length: RAIN }, () => [Math.random() * 120 - 60, Math.random() * 40, Math.random() * 120 - 60]);
    rainGeo.setAttribute("position", new THREE.BufferAttribute(this.rainPos, 3));
    this.rain = new THREE.LineSegments(rainGeo, new THREE.LineBasicMaterial({ color: 0xaab4c0, transparent: true, opacity: 0.35 }));
    this.rain.frustumCulled = false;
    this.rain.visible = false;
    scene.add(this.rain);
    // Fireworks over the finish.
    const fwGeo = new THREE.BufferGeometry();
    this.fwPos = new Float32Array(FIREWORKS * 3);
    this.fwCol = new Float32Array(FIREWORKS * 3);
    fwGeo.setAttribute("position", new THREE.BufferAttribute(this.fwPos, 3));
    fwGeo.setAttribute("color", new THREE.BufferAttribute(this.fwCol, 3));
    this.fwPoints = new THREE.Points(fwGeo, new THREE.PointsMaterial({ size: 0.9, vertexColors: true, blending: THREE.AdditiveBlending, transparent: true, depthWrite: false }));
    this.fwPoints.frustumCulled = false;
    scene.add(this.fwPoints);
    this.fw = Array.from({ length: FIREWORKS }, () => ({ life: 0, x: 0, y: -99, z: 0, vx: 0, vy: 0, vz: 0 }));
    this.fwI = 0;
  }

  setLow(low) { this.low = low; }

  clear() {
    for (const s of this.smoke) { s.life = 0; s.sp.visible = false; }
    for (const s of this.sparks) s.life = 0;
    this.skidPos.fill(0);
    this.skids.geometry.attributes.position.needsUpdate = true;
    this.lastWheel.clear();
    for (const f of this.fw) f.life = 0;
  }

  puff(x, y, z, size, rise = 0.6) {
    if (this.low && Math.random() < 0.6) return;
    const s = this.smoke[this.smokeI++ % SMOKE];
    s.sp.position.set(x + (Math.random() - 0.5) * 0.4, y + 0.45, z + (Math.random() - 0.5) * 0.4);
    s.life = 1;
    s.rise = rise;
    s.sp.visible = true;
    s.sp.scale.setScalar(size);
  }

  burst(x, y, z, n = 18, speed = 7) {
    for (let i = 0; i < (this.low ? n / 3 : n); i++) {
      const s = this.sparks[this.sparkI++ % SPARKS];
      const a = Math.random() * Math.PI * 2, u = Math.random();
      Object.assign(s, { life: 0.5 + Math.random() * 0.4, x, y: y + 0.6, z, vx: Math.cos(a) * speed * u, vy: 2 + Math.random() * 4, vz: Math.sin(a) * speed * u });
    }
  }

  firework(x, y, z) {
    const hue = Math.random();
    const col = new THREE.Color().setHSL(hue, 1, 0.6);
    for (let i = 0; i < 90; i++) {
      const f = this.fw[this.fwI++ % FIREWORKS];
      const v = new THREE.Vector3().randomDirection().multiplyScalar(10 + Math.random() * 4);
      Object.assign(f, { life: 1.6, x, y, z, vx: v.x, vy: v.y, vz: v.z, r: col.r, g: col.g, b: col.b });
    }
  }

  // One skid mark segment from each rear wheel, joined to the last one.
  skid(pid, wheels) {
    const last = this.lastWheel.get(pid);
    this.lastWheel.set(pid, wheels);
    if (!last) return;
    for (let w = 0; w < 2; w++) {
      const [a, b] = [last[w], wheels[w]];
      if (a.distanceToSquared(b) > 9) continue; // jumped (respawn or a new lap of the sim)
      const i = this.skidI++ % SKIDS;
      const dx = b.x - a.x, dz = b.z - a.z, l = Math.hypot(dx, dz) || 1;
      const nx = (-dz / l) * 0.13, nz = (dx / l) * 0.13;
      this.skidPos.set([a.x + nx, a.y + 0.05, a.z + nz, a.x - nx, a.y + 0.05, a.z - nz, b.x + nx, b.y + 0.05, b.z + nz, b.x - nx, b.y + 0.05, b.z - nz], i * 12);
    }
    this.skids.geometry.attributes.position.needsUpdate = true;
  }

  noSkid(pid) { this.lastWheel.delete(pid); }

  // Smoke, sparks and skids for this frame. cars: [{ car, pose }].
  update(dt, cars, rain, cameraPos) {
    for (const { car, pose } of cars) {
      const f = new THREE.Vector3(Math.cos(pose.a), 0, Math.sin(pose.a));
      const n = new THREE.Vector3(-f.z, 0, f.x);
      const rear = (side) => new THREE.Vector3(pose.x - f.x * 1.4 + n.x * side * 0.8, pose.y, pose.z - f.z * 1.4 + n.z * side * 0.8);
      const sliding = (car.sliding || car.drifting || car.spin > 0) && !car.offRoad && Math.abs(car.v) > 60;
      if (sliding) {
        const [l, r] = [rear(1), rear(-1)];
        this.skid(car.pid, [l, r]);
        if (Math.random() < 0.85) { this.puff(l.x, l.y, l.z, 1.3); this.puff(r.x, r.y, r.z, 1.3); }
      } else {
        this.noSkid(car.pid);
      }
      if (car.offRoad && Math.abs(car.v) > 60 && Math.random() < 0.5) {
        const p = rear(Math.random() < 0.5 ? 1 : -1);
        const s = this.smoke[this.smokeI % SMOKE];
        this.puff(p.x, p.y, p.z, 1.6, 0.3);
        s.sp.material.color.set(0xb59b74); // dust
      } else if (rain && Math.abs(car.v) > 150 && Math.random() < 0.6) {
        const p = rear(Math.random() < 0.5 ? 1 : -1);
        const s = this.smoke[this.smokeI % SMOKE];
        this.puff(p.x, p.y, p.z, 1.9, 0.4);
        s.sp.material.color.set(0xd5dde6); // spray
      }
    }
    for (const s of this.smoke) {
      if (s.life <= 0) continue;
      s.life -= dt * 0.9;
      s.sp.position.y += dt * s.rise;
      s.sp.scale.multiplyScalar(1 + dt * 1.5);
      s.sp.material.opacity = Math.max(0, s.life * 0.55);
      if (s.life <= 0) { s.sp.visible = false; s.sp.material.color.set(0xffffff); }
    }
    for (let i = 0; i < SPARKS; i++) {
      const s = this.sparks[i];
      if (s.life > 0) {
        s.life -= dt;
        s.vy -= 18 * dt;
        s.x += s.vx * dt; s.y += s.vy * dt; s.z += s.vz * dt;
        if (s.life <= 0) s.y = -99;
      }
      this.sparkPos.set([s.x, s.y, s.z], i * 3);
    }
    this.sparkPoints.geometry.attributes.position.needsUpdate = true;
    for (let i = 0; i < FIREWORKS; i++) {
      const f = this.fw[i];
      if (f.life > 0) {
        f.life -= dt;
        f.vy -= 6 * dt;
        f.vx *= 0.985; f.vy *= 0.985; f.vz *= 0.985;
        f.x += f.vx * dt; f.y += f.vy * dt; f.z += f.vz * dt;
        if (f.life <= 0) f.y = -99;
        const k = Math.max(0, Math.min(1, f.life));
        this.fwCol.set([f.r * k, f.g * k, f.b * k], i * 3);
      }
      this.fwPos.set([f.x, f.y, f.z], i * 3);
    }
    this.fwPoints.geometry.attributes.position.needsUpdate = true;
    this.fwPoints.geometry.attributes.color.needsUpdate = true;
    this.rain.visible = rain;
    if (rain && cameraPos) {
      const { x: cx, y: cy, z: cz } = cameraPos;
      const count = this.low ? RAIN / 3 : RAIN;
      for (let i = 0; i < RAIN; i++) {
        const d = this.rainSeed[i];
        if (i >= count) { this.rainPos.fill(0, i * 6, i * 6 + 6); continue; }
        d[1] -= dt * 38;
        if (d[1] < -Math.max(2, cy)) d[1] += 40;
        const x = cx + d[0], y = cy + d[1] - 6, z = cz + d[2];
        this.rainPos.set([x, y, z, x + 0.05, y - 0.9, z], i * 6);
      }
      this.rain.geometry.attributes.position.needsUpdate = true;
    }
  }
}
