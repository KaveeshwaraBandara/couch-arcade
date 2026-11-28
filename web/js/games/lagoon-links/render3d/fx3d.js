// Effects: a splash and ripples when a ball goes in a pool, a ring on the felt where a putt is
// struck, a burst of sparkles in the player's colour as a ball drops, confetti for a birdie or
// better, and the score word ("Birdie!", "Par") rising over the cup. Pooled and capped (a third as
// many particles in low graphics).
import * as THREE from "three";
import { canvasTex } from "../../../render3d/util.js";

const MAX_DROPS = 360;
const MAX_CONFETTI = 260;
const RINGS = 10;
const POPUPS = 6;
const confettiColors = ["#e8476a", "#f6c945", "#2fa3a8", "#ffffff", "#f08a3c", "#7ad3ff"].map((c) => new THREE.Color(c));

const dotTex = canvasTex(32, 32, (g) => {
  const rg = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  rg.addColorStop(0, "rgba(255,255,255,1)");
  rg.addColorStop(0.45, "rgba(255,255,255,0.55)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 32, 32);
});
const ringTex = canvasTex(128, 128, (g) => {
  const rg = g.createRadialGradient(64, 64, 36, 64, 64, 64);
  rg.addColorStop(0, "rgba(255,255,255,0)");
  rg.addColorStop(0.8, "rgba(255,255,255,0.9)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 128, 128);
});

function popupTexture(big, small, color) {
  return canvasTex(512, 192, (g, w) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineJoin = "round";
    g.font = "900 104px 'Bricolage Grotesque', system-ui, sans-serif";
    g.lineWidth = 14;
    g.strokeStyle = "rgba(10,30,45,0.85)";
    g.strokeText(big, w / 2, 76, w - 16);
    g.fillStyle = color;
    g.fillText(big, w / 2, 76, w - 16);
    if (small) {
      g.font = "800 44px 'Bricolage Grotesque', system-ui, sans-serif";
      g.lineWidth = 9;
      g.strokeText(small, w / 2, 158, w - 20);
      g.fillStyle = "#ffffff";
      g.fillText(small, w / 2, 158, w - 20);
    }
  });
}

export class LinksEffects {
  constructor(scene) {
    this.low = false;
    // Droplets and sparkles: one cloud of points.
    this.pos = new Float32Array(MAX_DROPS * 3).fill(-999);
    this.col = new Float32Array(MAX_DROPS * 3);
    this.vel = new Float32Array(MAX_DROPS * 3);
    this.life = new Float32Array(MAX_DROPS);
    this.base = new Float32Array(MAX_DROPS * 3);
    this.grav = new Float32Array(MAX_DROPS);
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.drops = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.07, map: dotTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.drops.frustumCulled = false;
    this.drops.renderOrder = 8;
    scene.add(this.drops);

    // Confetti: little paper squares tumbling down.
    this.confetti = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.06, 0.035), new THREE.MeshBasicMaterial({ side: THREE.DoubleSide }), MAX_CONFETTI);
    this.confetti.frustumCulled = false;
    this.bits = Array.from({ length: MAX_CONFETTI }, () => ({ life: 0, p: new THREE.Vector3(), v: new THREE.Vector3(), r: new THREE.Euler(), w: new THREE.Vector3() }));
    this.bitNext = 0;
    this.m4 = new THREE.Matrix4();
    this.qq = new THREE.Quaternion();
    this.one = new THREE.Vector3(1, 1, 1);
    for (let i = 0; i < MAX_CONFETTI; i++) {
      this.confetti.setMatrixAt(i, this.m4.makeScale(0, 0, 0));
      this.confetti.setColorAt(i, confettiColors[i % confettiColors.length]);
    }
    scene.add(this.confetti);

    // Rings lying flat: ripples on the water, the strike of a putt, a ball dropping in.
    const ringGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: RINGS }, () => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({ map: ringTex, transparent: true, depthWrite: false, toneMapped: false }));
      m.visible = false;
      m.renderOrder = 9;
      m.userData = { t: 1, life: 0.4, size: 1, from: 0.2 };
      scene.add(m);
      return m;
    });
    this.ringNext = 0;

    this.popups = Array.from({ length: POPUPS }, () => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ transparent: true, depthTest: false, depthWrite: false, sizeAttenuation: false }));
      s.visible = false;
      s.renderOrder = 21;
      s.center.set(0.5, 0);
      s.userData = { t: 1, y: 0 };
      scene.add(s);
      return s;
    });
    this.popNext = 0;
  }

  setLow(on) {
    this.low = on;
  }

  burst(x, y, z, n, speed, up, color, gravity = 9) {
    const count = Math.ceil(n * (this.low ? 0.33 : 1));
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX_DROPS;
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      this.pos.set([x, y, z], i * 3);
      this.vel.set([Math.cos(a) * v, up * (0.5 + Math.random() * 0.8), Math.sin(a) * v], i * 3);
      this.base.set([color.r, color.g, color.b], i * 3);
      this.life[i] = 0.45 + Math.random() * 0.4;
      this.grav[i] = gravity;
    }
  }

  ring(x, y, z, size, color, life = 0.45, opacity = 1) {
    const m = this.rings[this.ringNext];
    this.ringNext = (this.ringNext + 1) % RINGS;
    m.position.set(x, y, z);
    m.material.color.copy(color);
    m.userData = { t: 0, life, size, opacity };
    m.visible = true;
  }

  // A ball into a pool: a crown of droplets and two ripples.
  splash(x, y, z) {
    const water = new THREE.Color(0.75, 0.95, 1.1);
    this.burst(x, y + 0.03, z, 34, 1.1, 2.6, water);
    this.ring(x, y + 0.004, z, 1.1, new THREE.Color(0.85, 1, 1), 0.7, 0.9);
    this.ring(x, y + 0.004, z, 1.9, new THREE.Color(0.85, 1, 1), 1.1, 0.5);
  }

  // The putter's strike: a quick white ring round the ball.
  strike(x, y, z, power) {
    this.ring(x, y + 0.006, z, 0.35 + power * 0.5, new THREE.Color(1, 1, 1), 0.3, 0.7);
  }

  // In the cup: sparkles in the player's colour and a ring round the hole.
  holed(x, y, z, color) {
    const c = color.clone().multiplyScalar(1.6);
    this.burst(x, y + 0.05, z, 26, 0.9, 2.2, c, 5);
    this.ring(x, y + 0.008, z, 1.3, c, 0.6);
  }

  // A birdie or better: confetti thrown up over the cup.
  celebrate(x, y, z, amount = 1) {
    const n = Math.ceil(90 * amount * (this.low ? 0.4 : 1));
    for (let k = 0; k < n; k++) {
      const b = this.bits[this.bitNext];
      this.bitNext = (this.bitNext + 1) % MAX_CONFETTI;
      const a = Math.random() * Math.PI * 2, v = 0.6 + Math.random() * 1.6;
      b.p.set(x, y + 0.2, z);
      b.v.set(Math.cos(a) * v, 3 + Math.random() * 2.5, Math.sin(a) * v);
      b.r.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
      b.w.set((Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14, (Math.random() - 0.5) * 14);
      b.life = 2.2 + Math.random();
    }
  }

  popup(x, y, z, big, small, color) {
    const s = this.popups[this.popNext];
    this.popNext = (this.popNext + 1) % POPUPS;
    s.material.map?.dispose();
    s.material.map = popupTexture(big, small, color);
    s.material.needsUpdate = true;
    s.position.set(x, y + 0.5, z);
    s.userData = { t: 0, y: y + 0.5 };
    s.visible = true;
  }

  update(dt) {
    for (let i = 0; i < MAX_DROPS; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) { this.pos[j + 1] = -999; continue; }
      this.vel[j + 1] -= this.grav[i] * dt;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      const fade = Math.min(1, this.life[i] * 3);
      this.col[j] = this.base[j] * fade;
      this.col[j + 1] = this.base[j + 1] * fade;
      this.col[j + 2] = this.base[j + 2] * fade;
    }
    this.drops.geometry.attributes.position.needsUpdate = true;
    this.drops.geometry.attributes.color.needsUpdate = true;

    let any = false;
    for (let i = 0; i < MAX_CONFETTI; i++) {
      const b = this.bits[i];
      if (b.life <= 0) continue;
      any = true;
      b.life -= dt;
      // Paper falls slowly: strong air drag, with a flutter.
      b.v.y -= 4.5 * dt;
      b.v.multiplyScalar(Math.exp(-2.2 * dt));
      b.p.addScaledVector(b.v, dt);
      b.p.x += Math.sin(b.life * 7 + i) * 0.15 * dt;
      b.r.x += b.w.x * dt; b.r.y += b.w.y * dt; b.r.z += b.w.z * dt;
      const s = b.life > 0 ? Math.min(1, b.life * 2) : 0;
      this.m4.compose(b.p, this.qq.setFromEuler(b.r), this.one.set(s, s, s));
      this.confetti.setMatrixAt(i, this.m4);
      if (b.life <= 0) this.confetti.setMatrixAt(i, this.m4.makeScale(0, 0, 0));
    }
    if (any || this.confettiWas) this.confetti.instanceMatrix.needsUpdate = true;
    this.confettiWas = any;

    for (const m of this.rings) {
      if (!m.visible) continue;
      const u = m.userData;
      u.t += dt / u.life;
      if (u.t >= 1) { m.visible = false; continue; }
      const k = 1 - (1 - u.t) ** 2;
      m.scale.setScalar(0.15 + k * u.size);
      m.material.opacity = (1 - u.t) * u.opacity;
    }

    for (const s of this.popups) {
      if (!s.visible) continue;
      const u = s.userData;
      u.t += dt / 1.9;
      if (u.t >= 1) { s.visible = false; continue; }
      const grow = u.t < 0.12 ? 0.6 + (u.t / 0.12) * 0.55 : 1.15 - Math.min(0.15, (u.t - 0.12) * 1.2);
      const h = 0.062 * grow;
      s.scale.set(h * (512 / 192), h, 1);
      s.position.y = u.y + u.t * 0.8;
      s.material.opacity = u.t > 0.75 ? (1 - u.t) / 0.25 : 1;
    }
  }

  dispose() {
    for (const s of this.popups) s.material.map?.dispose();
  }
}
