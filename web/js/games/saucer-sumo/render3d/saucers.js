// The saucers: a steel disc with a glowing bumper in the player's colour, a glass dome with a little
// pilot inside (its eyes show which way it faces), lights turning underneath and a pool of coloured
// light on the floor. Over each one a tag with the player's number and name (colour is never the
// only clue). Bracing shows a shield; a dash leaves a streak; a ring round the glow fills up as the
// dash recharges. Saucers lean into their moves, bob on their hover field and tumble when they fall.
import * as THREE from "three";
import { COLORS, playerNumber } from "../../../sim/constants.js";
import { canvasTex, damp } from "../../../render3d/util.js";
import { SAUCER_RADIUS, DASH_COOLDOWN } from "../constants.js";

const HOVER = 0.34; // how high a saucer floats over the floor
const R = SAUCER_RADIUS;
const WHITE = new THREE.Color(1, 1, 1);
const TAG_HEIGHT = 0.038; // the name tag's height on screen (sizeAttenuation off: a share of the view)

// Shared shapes and textures (every saucer uses the same ones, only colours differ).
const SHAPES = (() => {
  // The disc's cross-section, from the middle underneath out to the rim and back over the top.
  const hull = [[0, -0.2], [0.22, -0.21], [0.46, -0.16], [0.62, -0.08], [0.69, -0.02], [0.69, 0.03], [0.6, 0.08], [0.44, 0.12], [0.28, 0.14], [0, 0.15]]
    .map(([x, y]) => new THREE.Vector2(x * (R / 0.72), y));
  // The painted deck, from the rim inward (that order makes its faces point up).
  const deck = [[0.63, 0.074], [0.56, 0.092], [0.42, 0.127], [0.27, 0.142]].map(([x, y]) => new THREE.Vector2(x * (R / 0.72), y + 0.006));
  return {
    hull: new THREE.LatheGeometry(hull, 40),
    deck: new THREE.LatheGeometry(deck, 40),
    bumper: new THREE.TorusGeometry(R * 0.985, 0.075, 10, 48).rotateX(Math.PI / 2),
    dome: new THREE.SphereGeometry(0.29, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2),
    head: new THREE.SphereGeometry(0.15, 20, 14),
    eye: new THREE.SphereGeometry(0.035, 10, 8),
    bulb: new THREE.SphereGeometry(0.04, 8, 6),
    nose: new THREE.SphereGeometry(0.05, 10, 8),
    pool: new THREE.PlaneGeometry(3.2, 3.2).rotateX(-Math.PI / 2),
    ring: new THREE.RingGeometry(R * 1.14, R * 1.22, 48, 1).rotateX(-Math.PI / 2),
    shield: new THREE.SphereGeometry(1, 32, 18, 0, Math.PI * 2, 0, Math.PI * 0.62),
    streak: new THREE.PlaneGeometry(1, 1).translate(-0.5, 0, 0).rotateX(-Math.PI / 2),
  };
})();

const glowTex = canvasTex(128, 128, (g) => {
  const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
  rg.addColorStop(0, "rgba(255,255,255,0.9)");
  rg.addColorStop(0.35, "rgba(255,255,255,0.35)");
  rg.addColorStop(1, "rgba(255,255,255,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 128, 128);
});
// The hull's panels: seams running out from the middle underneath, a band round the rim with
// rivets, and a lighter top. A lathe's texture goes round the saucer across (u) and from the
// bottom middle (canvas bottom) to the top middle (canvas top) down the picture (v).
const hullTex = canvasTex(512, 128, (g, w, h) => {
  g.fillStyle = "#c3c9da";
  g.fillRect(0, 0, w, h);
  g.fillStyle = "#7f859a"; // the underside is darker
  g.fillRect(0, h * 0.56, w, h * 0.44);
  g.strokeStyle = "rgba(30,34,52,0.6)";
  g.lineWidth = 2;
  for (let i = 0; i < 16; i++) { // seams between the underside's panels
    const x = (i / 16) * w;
    g.beginPath();
    g.moveTo(x, h * 0.56);
    g.lineTo(x, h * 0.95);
    g.stroke();
  }
  for (const y of [0.44, 0.56, 0.75]) { // seams round the saucer
    g.beginPath();
    g.moveTo(0, y * h);
    g.lineTo(w, y * h);
    g.stroke();
  }
  g.fillStyle = "rgba(245,248,255,0.85)";
  for (let i = 0; i < 48; i++) { // rivets round the rim band
    g.beginPath();
    g.arc(((i + 0.5) / 48) * w, h * 0.5, 1.6, 0, Math.PI * 2);
    g.fill();
  }
});

// For the recharge ring: alpha goes round the circle 0 → 1, so alphaTest (1 − charge) shows
// exactly the charged part of the ring.
const sweepTex = canvasTex(128, 128, (g) => {
  const img = g.createImageData(128, 128);
  for (let y = 0; y < 128; y++) for (let x = 0; x < 128; x++) {
    const a = (Math.atan2(x - 64, -(y - 64)) / (Math.PI * 2) + 1) % 1;
    const i = (y * 128 + x) * 4;
    img.data[i] = img.data[i + 1] = img.data[i + 2] = 255;
    img.data[i + 3] = Math.round((1 - a) * 255);
  }
  g.putImageData(img, 0, 0);
}, { srgb: false });
const streakTex = canvasTex(128, 8, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, w, 0);
  gr.addColorStop(0, "rgba(255,255,255,0)");
  gr.addColorStop(1, "rgba(255,255,255,0.8)");
  g.fillStyle = gr;
  g.fillRect(0, 0, w, h);
});

// The bubble shown while bracing: bright at its edges, see-through in the middle.
function shieldMaterial(color) {
  return new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    uniforms: { color: { value: new THREE.Color(color) }, strength: { value: 0 }, time: { value: 0 } },
    vertexShader: `varying vec3 vN; varying vec3 vV; varying float vH;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vN = normalize(mat3(modelMatrix) * normal); vV = normalize(cameraPosition - wp.xyz); vH = position.y;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform vec3 color; uniform float strength, time; varying vec3 vN; varying vec3 vV; varying float vH;
      void main() {
        float rim = pow(1.0 - abs(dot(normalize(vN), vV)), 2.2);
        float bands = 0.75 + 0.25 * sin(vH * 40.0 - time * 8.0);
        gl_FragColor = vec4(color * (rim * 1.6 + 0.08) * bands * strength, 1.0); }`,
  });
}

// A tag with the player's number in their colour and their name.
function tagTexture(name, color, number) {
  const label = name.length > 12 ? `${name.slice(0, 11)}…` : name;
  const tex = canvasTex(320, 96, (g, w, h) => {
    g.font = "800 44px 'Bricolage Grotesque', system-ui, sans-serif";
    const tw = Math.min(w - 110, g.measureText(label).width);
    const pw = tw + 104, x0 = (w - pw) / 2;
    g.fillStyle = "rgba(10,8,28,0.72)";
    g.beginPath();
    g.roundRect(x0, 14, pw, 68, 34);
    g.fill();
    g.strokeStyle = color;
    g.lineWidth = 4;
    g.stroke();
    g.fillStyle = color;
    g.beginPath();
    g.arc(x0 + 34, 48, 24, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#0a0818";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText(String(number), x0 + 34, 50);
    g.fillStyle = "#fff";
    g.textAlign = "left";
    g.fillText(label, x0 + 70, 50, tw);
  });
  return tex;
}

class SaucerModel {
  constructor(parent, color) {
    const col = new THREE.Color(color);
    this.color = col;
    this.root = new THREE.Group(); // position on the floor
    this.tilt = new THREE.Group(); // leaning into moves (world axes)
    this.body = new THREE.Group(); // turned to face where it's going
    this.root.add(this.tilt);
    this.tilt.add(this.body);
    parent.add(this.root);

    const steel = new THREE.MeshStandardMaterial({ map: hullTex, metalness: 0.8, roughness: 0.4, envMapIntensity: 0.7 });
    const paint = new THREE.MeshStandardMaterial({ color: col, metalness: 0.45, roughness: 0.3 });
    this.bumperMat = new THREE.MeshStandardMaterial({ color: col, emissive: col, emissiveIntensity: 0.55, metalness: 0.3, roughness: 0.35 });
    const glass = new THREE.MeshStandardMaterial({ color: 0xa6e8ff, metalness: 0.1, roughness: 0.04, transparent: true, opacity: 0.42, envMapIntensity: 2 });
    const skin = new THREE.MeshStandardMaterial({ color: col.clone().lerp(new THREE.Color(0xffffff), 0.35), roughness: 0.55 });
    const dark = new THREE.MeshBasicMaterial({ color: 0x0a0a14 });
    this.lightMat = new THREE.MeshBasicMaterial({ color: col.clone().multiplyScalar(2.2), toneMapped: false });

    const add = (geo, mat, parentGroup = this.body, shadow = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = shadow;
      parentGroup.add(m);
      return m;
    };
    add(SHAPES.hull, steel);
    add(SHAPES.deck, paint);
    add(SHAPES.bumper, this.bumperMat);
    const dome = add(SHAPES.dome, glass, this.body, false);
    dome.position.y = 0.14;
    dome.renderOrder = 3;
    const head = add(SHAPES.head, skin, this.body, false);
    head.position.y = 0.22;
    head.scale.set(1, 0.9, 1);
    for (const side of [-1, 1]) { // the pilot looks along +x, the way the saucer faces
      const eye = add(SHAPES.eye, dark, this.body, false);
      eye.position.set(0.125, 0.25, side * 0.055);
    }
    const nose = add(SHAPES.nose, new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffffff).multiplyScalar(2), toneMapped: false }), this.body, false);
    nose.position.set(R * 0.99, 0.0, 0);
    // Lights round the underside, turning.
    this.lights = new THREE.Group();
    this.lights.position.y = -0.17;
    for (let i = 0; i < 8; i++) {
      const a = (i / 8) * Math.PI * 2;
      const b = add(SHAPES.bulb, this.lightMat, this.lights, false);
      b.position.set(Math.cos(a) * R * 0.6, 0, Math.sin(a) * R * 0.6);
    }
    this.body.add(this.lights);

    // On the floor (not leaning): the pool of light, and the dash-recharge ring round it.
    this.pool = new THREE.Mesh(SHAPES.pool, new THREE.MeshBasicMaterial({
      map: glowTex, color: col.clone().multiplyScalar(0.9), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false,
    }));
    this.pool.renderOrder = 4;
    this.ring = new THREE.Mesh(SHAPES.ring, new THREE.MeshBasicMaterial({
      alphaMap: sweepTex, alphaTest: 0.001, color: col.clone().multiplyScalar(1.4), transparent: true, depthWrite: false, toneMapped: false,
    }));
    this.ring.renderOrder = 5;
    this.streak = new THREE.Mesh(SHAPES.streak, new THREE.MeshBasicMaterial({
      map: streakTex, color: col.clone().multiplyScalar(1.6), transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, toneMapped: false, opacity: 0,
    }));
    this.streak.renderOrder = 6;
    this.floor = new THREE.Group();
    this.floor.add(this.pool, this.ring);
    parent.add(this.floor, this.streak);

    this.shield = new THREE.Mesh(SHAPES.shield, shieldMaterial(col.clone().lerp(new THREE.Color(0xffffff), 0.5)));
    this.shield.scale.set(1.08, 0.75, 1.08);
    this.shield.position.y = -0.18;
    this.shield.renderOrder = 7;
    this.tilt.add(this.shield);

    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false }));
    this.tag.renderOrder = 20;
    this.tag.center.set(0.5, 0);
    this.root.add(this.tag);
    this.tagKey = "";

    this.flash = 0; // bumper flash after a hit
    this.squash = 0;
    this.shieldOn = 0;
    this.trail = 0;
    this.ready = 1; // the "dash ready" ping
    this.lean = new THREE.Vector2();
    this.prev = null;
    this.phase = Math.random() * 10;
  }

  setTag(name, color, number) {
    const key = `${name}|${color}|${number}`;
    if (key === this.tagKey) return;
    this.tagKey = key;
    this.tag.material.map?.dispose();
    this.tag.material.map = tagTexture(name, color, number);
    this.tag.material.needsUpdate = true;
  }

  hit(power) {
    this.flash = Math.max(this.flash, 0.4 + power);
    this.squash = Math.max(this.squash, 0.5 + power * 0.8);
  }

  update(s, dt, time) {
    const standing = s.alive && !s.falling;
    this.root.visible = s.alive || s.falling;
    const speedX = s.vx ?? 0, speedZ = s.vz ?? 0;
    // Lean into the motion: the front dips the way it's going, harder when it's fast.
    const tiltK = Math.min(0.32, Math.hypot(speedX, speedZ) * 0.03);
    const len = Math.hypot(speedX, speedZ) || 1;
    this.lean.x += ((speedZ / len) * tiltK - this.lean.x) * damp(8, dt);
    this.lean.y += ((-speedX / len) * tiltK - this.lean.y) * damp(8, dt);
    this.tilt.rotation.set(this.lean.x, 0, this.lean.y);

    let y = HOVER + Math.sin(time * 2.6 + this.phase) * 0.035;
    if (s.bracing) y = HOVER * 0.55; // clamped down to the floor
    if (s.falling) {
      y = HOVER + s.y;
      const f = s.fallT ?? 0;
      this.tilt.rotation.x += f * 2.2;
      this.tilt.rotation.z += f * 1.3;
    }
    this.root.position.set(s.x, y, s.z);
    this.body.rotation.y = -s.face;
    this.lights.rotation.y += dt * (s.dashT > 0 ? 14 : 3);

    // A hit squashes it for a moment and the bumper flashes white.
    this.squash = Math.max(0, this.squash - dt * 5);
    const sq = Math.sin(this.squash * 9) * this.squash * 0.07;
    this.body.scale.set(1 + sq, 1 - sq * 1.4, 1 + sq);
    this.flash = Math.max(0, this.flash - dt * 4);
    this.bumperMat.emissive.copy(this.color).lerp(WHITE, Math.min(1, this.flash));
    this.bumperMat.emissiveIntensity = 0.55 + this.flash * 1.6 + (s.dashT > 0 ? 0.8 : 0);

    // The floor glow stays on the floor; it fades as the saucer falls away from it.
    this.floor.visible = standing || (s.falling && (s.fallT ?? 0) < 0.4);
    this.floor.position.set(s.x, 0.02, s.z);
    this.pool.material.opacity = s.falling ? Math.max(0, 1 - (s.fallT ?? 0) * 2.5) : s.bracing ? 1 : 0.8;
    const charge = 1 - Math.min(1, (s.dashCd ?? 0) / DASH_COOLDOWN);
    if (charge < 1) this.ready = 0;
    else this.ready = Math.min(1, this.ready + dt * 2.5);
    this.ring.material.alphaTest = Math.max(0.001, 1 - charge);
    this.ring.material.opacity = charge < 1 ? 0.5 : 0.22 + Math.sin(this.ready * Math.PI) * 0.7;
    this.ring.visible = standing && s.alive;

    // Bracing: the shield comes up; it flickers when the bar is nearly empty.
    const wantShield = s.bracing ? 1 : 0;
    this.shieldOn += (wantShield - this.shieldOn) * damp(s.bracing ? 18 : 10, dt);
    const flicker = s.bracing && (s.braceBar ?? 1) < 0.25 ? 0.6 + 0.4 * Math.sin(time * 40) : 1;
    this.shield.visible = this.shieldOn > 0.02;
    this.shield.material.uniforms.strength.value = this.shieldOn * flicker;
    this.shield.material.uniforms.time.value = time;
    const pop = 0.85 + this.shieldOn * 0.15;
    this.shield.scale.set(1.08 * pop, 0.75 * pop, 1.08 * pop);

    // A streak behind a dashing saucer, as long as it's fast.
    this.trail = s.dashT > 0 ? 1 : Math.max(0, this.trail - dt * 4);
    this.streak.visible = this.trail > 0.01 && !s.falling;
    if (this.streak.visible) {
      const speed = Math.hypot(speedX, speedZ);
      this.streak.position.set(s.x, HOVER * 0.6, s.z);
      this.streak.rotation.y = -Math.atan2(speedZ, speedX);
      this.streak.scale.set(Math.max(0.5, speed * 0.32), 1, R * 1.6);
      this.streak.material.opacity = this.trail * 0.75;
    }

    // The tag keeps the same size on screen, wherever the camera is.
    this.tag.visible = standing;
    this.tag.position.set(0, 0.62, 0);
    this.tag.scale.set(TAG_HEIGHT * (320 / 96), TAG_HEIGHT, 1);
  }

  dispose() {
    for (const g of [this.root, this.floor, this.streak]) {
      g.parent?.remove(g);
      g.traverse((o) => {
        for (const m of [].concat(o.material ?? [])) {
          if (o === this.tag) m.map?.dispose();
          m.dispose();
        }
      });
    }
  }
}

// All the saucers in the game, made as players appear and dropped when they leave.
export class SaucerFleet {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.models = new Map(); // pid → { model, color }
    this.time = 0;
  }

  get(pid) {
    return this.models.get(pid)?.model ?? null;
  }

  update(game, dt) {
    this.time += dt;
    const seen = new Set();
    for (const s of game.saucers ?? []) {
      const p = game.players?.get(s.pid);
      const colorIndex = p?.color ?? 0;
      const hex = COLORS[colorIndex % COLORS.length];
      let entry = this.models.get(s.pid);
      if (entry && entry.color !== hex) { entry.model.dispose(); entry = null; }
      if (!entry) {
        entry = { model: new SaucerModel(this.group, hex), color: hex };
        this.models.set(s.pid, entry);
      }
      entry.model.setTag(p?.name ?? "?", hex, playerNumber(colorIndex));
      entry.model.update(s, dt, this.time);
      seen.add(s.pid);
    }
    for (const [pid, entry] of this.models) {
      if (!seen.has(pid)) { entry.model.dispose(); this.models.delete(pid); }
    }
  }

  dispose() {
    for (const e of this.models.values()) e.model.dispose();
    this.models.clear();
  }
}
