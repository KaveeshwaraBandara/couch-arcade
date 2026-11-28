// Effects: sparks and a shock ring where saucers bump, embers from crumbling tiles, a flash in the
// clouds where a saucer lands, and a "KO!" tag over the edge in the colour of whoever did it.
// Everything is pooled and capped (a third as many sparks in low graphics).
import * as THREE from "three";
import { canvasTex } from "../../../render3d/util.js";
import { CLOUD_Y } from "./look.js";

const MAX_SPARKS = 480;
const RINGS = 8;
const POPUPS = 6;

const dotTex = canvasTex(32, 32, (g) => {
  const rg = g.createRadialGradient(16, 16, 0, 16, 16, 16);
  rg.addColorStop(0, "rgba(255,255,255,1)");
  rg.addColorStop(0.4, "rgba(255,255,255,0.5)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 32, 32);
});
const ringTex = canvasTex(128, 128, (g) => {
  const rg = g.createRadialGradient(64, 64, 30, 64, 64, 64);
  rg.addColorStop(0, "rgba(255,255,255,0)");
  rg.addColorStop(0.75, "rgba(255,255,255,0.9)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 128, 128);
});

function popupTexture(big, small, color) {
  return canvasTex(512, 192, (g, w) => {
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "900 110px 'Bricolage Grotesque', system-ui, sans-serif";
    g.lineJoin = "round";
    g.lineWidth = 14;
    g.strokeStyle = "rgba(8,6,24,0.85)";
    g.strokeText(big, w / 2, 76);
    g.fillStyle = color;
    g.fillText(big, w / 2, 76);
    if (small) {
      g.font = "800 44px 'Bricolage Grotesque', system-ui, sans-serif";
      g.lineWidth = 9;
      g.strokeText(small, w / 2, 158, w - 20);
      g.fillStyle = "#ffffff";
      g.fillText(small, w / 2, 158, w - 20);
    }
  });
}

export class SumoEffects {
  constructor(scene) {
    this.scene = scene;
    this.low = false;
    // Sparks: one Points cloud; dead sparks sit far below, out of sight.
    this.pos = new Float32Array(MAX_SPARKS * 3).fill(-999);
    this.col = new Float32Array(MAX_SPARKS * 3);
    this.vel = new Float32Array(MAX_SPARKS * 3);
    this.life = new Float32Array(MAX_SPARKS);
    this.base = new Float32Array(MAX_SPARKS * 3); // each spark's full colour, faded by life
    this.next = 0;
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.BufferAttribute(this.pos, 3).setUsage(THREE.DynamicDrawUsage));
    geo.setAttribute("color", new THREE.BufferAttribute(this.col, 3).setUsage(THREE.DynamicDrawUsage));
    this.sparks = new THREE.Points(geo, new THREE.PointsMaterial({
      size: 0.16, map: dotTex, vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.sparks.frustumCulled = false;
    this.sparks.renderOrder = 8;
    scene.add(this.sparks);

    // Shock rings, lying flat where the hit was.
    const ringGeo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2);
    this.rings = Array.from({ length: RINGS }, () => {
      const m = new THREE.Mesh(ringGeo, new THREE.MeshBasicMaterial({
        map: ringTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
      }));
      m.visible = false;
      m.renderOrder = 9;
      m.userData = { t: 1, life: 0.35, size: 3 };
      scene.add(m);
      return m;
    });
    this.ringNext = 0;

    // Pop-up words ("KO!") over the edge, rising and fading.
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

  // A burst of sparks: n of them, from (x, y, z), flying out at up to `speed`, in a colour.
  burst(x, y, z, n, speed, color, up = 2) {
    const count = Math.ceil(n * (this.low ? 0.33 : 1));
    for (let k = 0; k < count; k++) {
      const i = this.next;
      this.next = (this.next + 1) % MAX_SPARKS;
      const a = Math.random() * Math.PI * 2, v = speed * (0.3 + Math.random() * 0.7);
      this.pos.set([x, y, z], i * 3);
      this.vel.set([Math.cos(a) * v, up * (0.4 + Math.random()), Math.sin(a) * v], i * 3);
      this.base.set([color.r, color.g, color.b], i * 3);
      this.life[i] = 0.35 + Math.random() * 0.35;
    }
  }

  ring(x, y, z, size, color, life = 0.35) {
    const m = this.rings[this.ringNext];
    this.ringNext = (this.ringNext + 1) % RINGS;
    m.position.set(x, y, z);
    m.material.color.copy(color);
    m.userData = { t: 0, life, size };
    m.visible = true;
  }

  // Two saucers met: hot white-gold sparks and a shock ring, bigger the harder they hit.
  bump(ev) {
    if (ev.power < 0.08) return;
    const hot = new THREE.Color(1.6, 1.25, 0.7);
    this.burst(ev.x, 0.35, ev.z, 6 + ev.power * 26, 3 + ev.power * 7, hot, 1.5 + ev.power * 3);
    if (ev.power > 0.2) this.ring(ev.x, 0.36, ev.z, 1.2 + ev.power * 3.2, new THREE.Color(1.2, 1.1, 1), 0.3 + ev.power * 0.2);
  }

  // A dash: a puff of the saucer's colour out of the back.
  dash(x, z, color) {
    this.burst(x, 0.25, z, 10, 2.5, color.clone().multiplyScalar(1.5), 0.6);
  }

  // A tile breaking away: red-orange embers off its edge.
  crumble(x, z) {
    this.burst(x, 0.05, z, 7, 1.6, new THREE.Color(1.5, 0.45, 0.15), 2.5);
  }

  // A saucer reached the clouds: a ring of light spreads out in its colour.
  splash(x, z, color) {
    this.ring(x, CLOUD_Y + 0.3, z, 14, color.clone().multiplyScalar(1.6), 1.1);
  }

  popup(x, z, big, small, color) {
    const s = this.popups[this.popNext];
    this.popNext = (this.popNext + 1) % POPUPS;
    s.material.map?.dispose();
    s.material.map = popupTexture(big, small, color);
    s.material.needsUpdate = true;
    s.position.set(x, 1.2, z);
    s.userData = { t: 0, y: 1.2 };
    s.visible = true;
  }

  update(dt) {
    // Sparks fly, fall and fade.
    for (let i = 0; i < MAX_SPARKS; i++) {
      if (this.life[i] <= 0) continue;
      this.life[i] -= dt;
      const j = i * 3;
      if (this.life[i] <= 0) { this.pos[j + 1] = -999; continue; }
      this.vel[j + 1] -= 9 * dt;
      const drag = Math.exp(-2 * dt);
      this.vel[j] *= drag;
      this.vel[j + 2] *= drag;
      this.pos[j] += this.vel[j] * dt;
      this.pos[j + 1] += this.vel[j + 1] * dt;
      this.pos[j + 2] += this.vel[j + 2] * dt;
      const fade = Math.min(1, this.life[i] * 3);
      this.col[j] = this.base[j] * fade;
      this.col[j + 1] = this.base[j + 1] * fade;
      this.col[j + 2] = this.base[j + 2] * fade;
    }
    this.sparks.geometry.attributes.position.needsUpdate = true;
    this.sparks.geometry.attributes.color.needsUpdate = true;

    for (const m of this.rings) {
      if (!m.visible) continue;
      const u = m.userData;
      u.t += dt / u.life;
      if (u.t >= 1) { m.visible = false; continue; }
      const k = 1 - (1 - u.t) ** 2;
      m.scale.setScalar(0.3 + k * u.size);
      m.material.opacity = 1 - u.t;
    }

    for (const s of this.popups) {
      if (!s.visible) continue;
      const u = s.userData;
      u.t += dt / 1.6;
      if (u.t >= 1) { s.visible = false; continue; }
      // Pops in big, settles, drifts up and fades at the end.
      const grow = u.t < 0.12 ? 0.6 + (u.t / 0.12) * 0.55 : 1.15 - Math.min(0.15, (u.t - 0.12) * 1.2);
      const h = 0.07 * grow;
      s.scale.set(h * (512 / 192), h, 1);
      s.position.y = u.y + u.t * 1.2;
      s.material.opacity = u.t > 0.75 ? (1 - u.t) / 0.25 : 1;
    }
  }

  dispose() {
    for (const s of this.popups) s.material.map?.dispose();
  }
}
