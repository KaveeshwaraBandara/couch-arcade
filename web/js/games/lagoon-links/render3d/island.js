// The island round the holes: lawns and low mounds, a sandy beach into a clear lagoon, coconut
// palms swaying round the coast, flowering bushes in the gaps between the holes, stepping stones
// from each green to the next tee, rocks on the beach, a smoking volcano at the back, and other
// islands on the horizon. All of it is built once, from seeded random numbers, so every screen
// shows the same island.
import * as THREE from "three";
import { rand } from "../../../render3d/util.js";
import { textures } from "./textures.js";
import { waterMaterial } from "./water.js";
import { GeoBuilder } from "./geo.js";
import {
  terrainHeight, shoreDistance, courseDistance, groundKind, holeOffset, holes, HOLE_COUNT,
  GROUND_Y, SEA_Y, VOLCANO,
} from "./layout.js";

const AREA = { x0: -78, z0: -88, w: 156, d: 156 }; // the ground mesh (and the sea-floor map)
const m4 = new THREE.Matrix4();
const q = new THREE.Quaternion();
const up = new THREE.Vector3(0, 1, 0);

export class Island {
  constructor(scene) {
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.r = rand(2024);
    this.time = 0;
    this.makeGround();
    this.makeSea();
    this.palms = this.makePalms();
    this.makeBushes();
    this.makeRocks();
    this.makeStones();
    this.makeVolcanoFx();
    this.makeFarIslands();
  }

  // ---------- Ground ----------
  makeGround() {
    const t = textures();
    const seg = 156;
    const geo = new THREE.PlaneGeometry(AREA.w, AREA.d, seg, seg).rotateX(-Math.PI / 2);
    geo.translate(AREA.x0 + AREA.w / 2, 0, AREA.z0 + AREA.d / 2);
    const p = geo.attributes.position;
    const colors = new Float32Array(p.count * 3);
    const lawn = new THREE.Color(0x5f9a3c), lawn2 = new THREE.Color(0x77ad48), dry = new THREE.Color(0xe7d3a0);
    const wet = new THREE.Color(0xbfa772), jungle = new THREE.Color(0x3d6b2a), rock = new THREE.Color(0x4b403b);
    const c = new THREE.Color();
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i);
      const y = terrainHeight(x, z);
      p.setY(i, y);
      const d = shoreDistance(x, z);
      // Lawn, in big soft patches of two greens…
      const patch = 0.5 + 0.5 * Math.sin(x * 0.13 + Math.sin(z * 0.09) * 2) * Math.sin(z * 0.11 + 1.7);
      c.copy(lawn).lerp(lawn2, patch * 0.7);
      // …into dry sand at the coast, wet sand at the water's edge.
      c.lerp(dry, smooth(-1.6, 0.4, d));
      if (y < SEA_Y + 0.12) c.lerp(wet, smooth(SEA_Y + 0.12, SEA_Y - 0.05, y));
      // The volcano: jungle on its lower slopes, bare rock above.
      const vr = Math.hypot(x - VOLCANO.x, (z - VOLCANO.z) * 1.15) / VOLCANO.r;
      if (vr < 1 && y > SEA_Y + 0.3) {
        const k = smooth(SEA_Y + 0.3, SEA_Y + 1.2, y);
        c.lerp(jungle, k);
        c.lerp(rock, smooth(3.5, 7.5, y) * k);
      }
      colors.set([c.r, c.g, c.b], i * 3);
    }
    geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const map = t.ground.clone();
    map.repeat.set(AREA.w / 3, AREA.d / 3);
    map.needsUpdate = true;
    const nmap = t.groundNormal.clone();
    nmap.repeat.copy(map.repeat);
    nmap.needsUpdate = true;
    const mesh = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, map, normalMap: nmap, roughness: 0.95 }));
    mesh.receiveShadow = true;
    this.group.add(mesh);
    this.ground = mesh;
  }

  // ---------- The lagoon ----------
  makeSea() {
    // How deep the water is over the sea floor, as a small map the water shader reads.
    const N = 192;
    const data = new Uint8Array(N * N * 4);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const x = AREA.x0 + ((i + 0.5) / N) * AREA.w, z = AREA.z0 + ((j + 0.5) / N) * AREA.d;
        const depth = Math.max(0, Math.min(4, SEA_Y - terrainHeight(x, z)));
        data[(j * N + i) * 4] = Math.round((depth / 4) * 255);
        data[(j * N + i) * 4 + 3] = 255;
      }
    }
    const tex = new THREE.DataTexture(data, N, N);
    tex.magFilter = tex.minFilter = THREE.LinearFilter;
    tex.needsUpdate = true;
    this.seaMat = waterMaterial({ depth: { texture: tex, rect: [AREA.x0, AREA.z0, AREA.w, AREA.d] }, scale: 0.7 });
    const sea = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000).rotateX(-Math.PI / 2), this.seaMat);
    sea.position.y = SEA_Y;
    this.group.add(sea);
  }

  // ---------- Palms ----------
  // Three shapes of coconut palm (curved trunks of different heights), each drawn for every palm of
  // that shape at once. The fronds sway a little in the breeze.
  makePalms() {
    const t = textures();
    const spots = [];
    const r = this.r;
    for (let z = AREA.z0; z < 40; z += 3.2) {
      for (let x = -50; x < 50; x += 3.2) {
        const px = x + (r() - 0.5) * 2.6, pz = z + (r() - 0.5) * 2.6;
        const d = shoreDistance(px, pz);
        if (d > 2.8 || d < -14 || courseDistance(px, pz) < 2.6) continue;
        if (Math.hypot(px - VOLCANO.x, (pz - VOLCANO.z) * 1.15) < VOLCANO.r * 0.85) continue;
        if (inCameraBand(px, pz)) continue;
        const beach = d > -2.5;
        if (r() > (beach ? 0.62 : 0.3)) continue;
        spots.push({ x: px, z: pz, lean: beach ? Math.atan2(pz, px) : r() * Math.PI * 2 });
      }
    }
    const kinds = [0, 1, 2].map((k) => palmGeometry(k, rand(300 + k)));
    const trunkMat = new THREE.MeshStandardMaterial({ map: t.bark, roughness: 0.9 });
    const out = [];
    kinds.forEach((g, k) => {
      const mine = spots.filter((_, i) => i % 3 === k);
      if (!mine.length) return;
      const frondMat = new THREE.MeshStandardMaterial({ map: t.frond, alphaTest: 0.45, side: THREE.DoubleSide, roughness: 0.75 });
      const sway = { value: 0 };
      frondMat.onBeforeCompile = (shader) => {
        shader.uniforms.sway = sway;
        shader.vertexShader = shader.vertexShader
          .replace("#include <common>", `#include <common>\nuniform float sway;\nconst vec3 crown = vec3(${g.crown.x.toFixed(3)}, ${g.crown.y.toFixed(3)}, ${g.crown.z.toFixed(3)});`)
          .replace("#include <begin_vertex>", `#include <begin_vertex>
            float reach = length(transformed.xz - crown.xz);
            float ph = instanceMatrix[3].x * 0.37 + instanceMatrix[3].z * 0.23;
            transformed.y += sin(sway * 1.7 + ph + reach * 1.3) * 0.045 * reach;
            transformed.x += sin(sway * 1.1 + ph) * 0.03 * reach;`);
      };
      const trunks = new THREE.InstancedMesh(g.trunk, trunkMat, mine.length);
      const fronds = new THREE.InstancedMesh(g.fronds, frondMat, mine.length);
      mine.forEach((s, i) => {
        const y = terrainHeight(s.x, s.z) - 0.05;
        const sc = 0.85 + r() * 0.35;
        q.setFromAxisAngle(up, -s.lean);
        m4.compose(new THREE.Vector3(s.x, y, s.z), q, new THREE.Vector3(sc, sc, sc));
        trunks.setMatrixAt(i, m4);
        fronds.setMatrixAt(i, m4);
      });
      for (const m of [trunks, fronds]) {
        m.castShadow = true;
        m.receiveShadow = m === trunks;
        this.group.add(m);
      }
      out.push({ sway });
    });
    return out;
  }

  // ---------- Shrubs and flowers ----------
  // Rounded shrubs of small leaves, planted in drifts in the lawns between the holes and in the
  // planters inside them, some of them in flower.
  makeBushes() {
    const t = textures();
    const r = this.r;
    const spots = [];
    for (let z = -40; z < 40; z += 1.3) {
      for (let x = -46; x < 46; x += 1.3) {
        const px = x + (r() - 0.5) * 1.1, pz = z + (r() - 0.5) * 1.1;
        if (groundKind(px, pz, 0.6) !== "grass") continue;
        const drift = Math.sin(px * 0.35 + 2) * Math.sin(pz * 0.41) + Math.sin(px * 0.9 + pz * 0.7) * 0.4;
        const inside = courseDistance(px, pz) === 0; // a gap inside a hole: a planter
        if (r() > (inside ? 0.7 : drift > 0.55 ? 0.5 : 0.025)) continue;
        spots.push({ x: px, z: pz, s: inside ? 0.32 + r() * 0.16 : 0.3 + r() * 0.3 });
      }
    }
    const leaves = t.leaves.clone();
    leaves.repeat.set(3, 2);
    leaves.needsUpdate = true;
    const mat = new THREE.MeshStandardMaterial({ map: leaves, normalMap: t.leavesNormal, normalScale: new THREE.Vector2(1.2, 1.2), roughness: 0.8 });
    const kinds = [0, 1].map((k) => shrubGeometry(rand(500 + k)));
    const tints = [0xffffff, 0xd9f0c8, 0xc7dcb6, 0xeaffd6].map((h) => new THREE.Color(h));
    const petals = [0xff5a7a, 0xffc93c, 0xffffff, 0xff8a3c, 0xe05cc0].map((h) => new THREE.Color(h));
    const flowerList = [];
    const meshes = kinds.map((geo) => new THREE.InstancedMesh(geo, mat, Math.max(1, Math.ceil(spots.length / 2))));
    const counts = [0, 0];
    const v = new THREE.Vector3();
    spots.forEach((s, i) => {
      const k = i % 2, m = meshes[k], j = counts[k]++;
      const y = terrainHeight(s.x, s.z) - 0.04;
      const yaw = r() * 6.28;
      const sc = new THREE.Vector3(s.s * (0.9 + r() * 0.3), s.s * (0.75 + r() * 0.3), s.s * (0.9 + r() * 0.3));
      q.setFromAxisAngle(up, yaw);
      m4.compose(new THREE.Vector3(s.x, y, s.z), q, sc);
      m.setMatrixAt(j, m4);
      m.setColorAt(j, tints[Math.floor(r() * tints.length)]);
      if (r() < 0.45) {
        const col = petals[Math.floor(r() * petals.length)];
        for (let f = 0; f < 9; f++) {
          // A point on the shrub's upper surface, facing out.
          const a = r() * 6.28, el = 0.2 + r() * 1.2;
          v.set(Math.cos(a) * Math.cos(el), Math.sin(el) * 0.95 + 0.45, Math.sin(a) * Math.cos(el)).multiply(sc);
          flowerList.push({ p: new THREE.Vector3(s.x + v.x, y + v.y + 0.02, s.z + v.z), n: new THREE.Vector3(Math.cos(a) * Math.cos(el), Math.sin(el) + 0.3, Math.sin(a) * Math.cos(el)).normalize(), col });
        }
      }
    });
    meshes.forEach((m, k) => {
      m.count = counts[k];
      m.castShadow = true;
      m.receiveShadow = true;
      this.group.add(m);
    });
    const flowers = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.11, 0.11), new THREE.MeshStandardMaterial({ map: t.flower, alphaTest: 0.5, side: THREE.DoubleSide, roughness: 0.6 }), Math.max(1, flowerList.length));
    const look = new THREE.Object3D();
    flowerList.forEach((f, i) => {
      look.position.copy(f.p);
      look.lookAt(f.p.clone().add(f.n));
      look.rotateZ(r() * 6.28);
      look.updateMatrix();
      flowers.setMatrixAt(i, look.matrix);
      flowers.setColorAt(i, f.col);
    });
    flowers.count = flowerList.length;
    this.group.add(flowers);
  }

  // ---------- Rocks on the beach and the volcano ----------
  makeRocks() {
    const r = this.r;
    const list = [];
    for (let i = 0; i < 500 && list.length < 70; i++) {
      const a = r() * Math.PI * 2, rad = 30 + r() * 30;
      const x = Math.cos(a) * rad * 1.3, z = Math.sin(a) * rad;
      const d = shoreDistance(x, z);
      if (d < 1 || d > 7) continue;
      list.push({ x, z, s: 0.25 + r() * r() * 1.1 });
    }
    for (let i = 0; i < 26; i++) {
      const a = r() * Math.PI * 2, k = 0.3 + r() * 0.6;
      list.push({ x: VOLCANO.x + Math.cos(a) * VOLCANO.r * k, z: VOLCANO.z + (Math.sin(a) * VOLCANO.r * k) / 1.15, s: 0.6 + r() * 1.4 });
    }
    const geo = lumpy(new THREE.DodecahedronGeometry(1, 1), rand(9), 0.25);
    const rocks = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0x8a7f74, roughness: 0.9, flatShading: true }), list.length);
    list.forEach((o, i) => {
      q.setFromEuler(new THREE.Euler(r() * 0.5, r() * 6.28, r() * 0.5));
      m4.compose(new THREE.Vector3(o.x, terrainHeight(o.x, o.z) + o.s * 0.15, o.z), q, new THREE.Vector3(o.s, o.s * (0.5 + r() * 0.3), o.s * (0.8 + r() * 0.4)));
      rocks.setMatrixAt(i, m4);
      rocks.setColorAt(i, new THREE.Color().setHSL(0.08, 0.08 + r() * 0.08, 0.42 + r() * 0.16));
    });
    rocks.castShadow = true;
    rocks.receiveShadow = true;
    this.group.add(rocks);
  }

  // ---------- Stepping stones from each green to the next tee ----------
  makeStones() {
    const r = this.r;
    const list = [];
    const all = holes();
    for (let n = 0; n + 1 < HOLE_COUNT; n++) {
      const a = holeOffset(n), b = holeOffset(n + 1);
      const from = { x: a.x + all[n].cup.x, z: a.z + all[n].cup.z };
      const to = { x: b.x + all[n + 1].tee.x, z: b.z + all[n + 1].tee.z };
      const len = Math.hypot(to.x - from.x, to.z - from.z);
      for (let s = 0; s < len; s += 0.75) {
        const k = s / len;
        const bend = Math.sin(k * Math.PI) * 1.2;
        const nx = -(to.z - from.z) / len, nz = (to.x - from.x) / len;
        const x = from.x + (to.x - from.x) * k + nx * bend + (r() - 0.5) * 0.2;
        const z = from.z + (to.z - from.z) * k + nz * bend + (r() - 0.5) * 0.2;
        if (groundKind(x, z, 0.5) !== "grass") continue;
        list.push({ x, z });
      }
    }
    const geo = new THREE.CylinderGeometry(1, 1, 1, 9);
    const stones = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ color: 0xcfc6b4, roughness: 0.85 }), list.length || 1);
    list.forEach((o, i) => {
      q.setFromAxisAngle(up, r() * 6.28);
      m4.compose(new THREE.Vector3(o.x, terrainHeight(o.x, o.z) + 0.01, o.z), q, new THREE.Vector3(0.26 + r() * 0.06, 0.06, 0.22 + r() * 0.06));
      stones.setMatrixAt(i, m4);
    });
    stones.count = list.length;
    stones.receiveShadow = true;
    this.group.add(stones);
  }

  // ---------- The volcano's glow and smoke ----------
  makeVolcanoFx() {
    const top = terrainHeight(VOLCANO.x, VOLCANO.z);
    const glow = new THREE.Mesh(new THREE.CircleGeometry(VOLCANO.r * 0.12, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.8, 0.55, 0.15), toneMapped: false }));
    glow.position.set(VOLCANO.x, top + 0.3, VOLCANO.z);
    this.group.add(glow);
    const puff = smokeTexture();
    this.smoke = Array.from({ length: 9 }, (_, i) => {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: puff, transparent: true, depthWrite: false, opacity: 0, color: 0xe9e4df }));
      s.userData = { t: i / 9, x: VOLCANO.x, y: top + 1, z: VOLCANO.z };
      this.group.add(s);
      return s;
    });
  }

  // ---------- Islands on the horizon ----------
  makeFarIslands() {
    const r = rand(77);
    const green = new THREE.MeshStandardMaterial({ color: 0x4f7f3c, roughness: 1, flatShading: true });
    const sand = new THREE.MeshStandardMaterial({ color: 0xe2cf9c, roughness: 1 });
    for (let i = 0; i < 7; i++) {
      const a = -Math.PI * 0.9 + (i / 6) * Math.PI * 1.1 + (r() - 0.5) * 0.3;
      const d = 260 + r() * 260, size = 18 + r() * 30;
      const g = new THREE.Group();
      const hill = new THREE.Mesh(lumpy(new THREE.SphereGeometry(1, 14, 8, 0, Math.PI * 2, 0, Math.PI / 2), rand(i), 0.12), green);
      hill.scale.set(size, size * (0.25 + r() * 0.35), size * 0.7);
      const beach = new THREE.Mesh(new THREE.CylinderGeometry(size * 1.12, size * 1.18, 0.6, 20), sand);
      beach.scale.z = 0.72;
      g.add(hill, beach);
      g.position.set(Math.cos(a) * d, SEA_Y - 0.3, Math.sin(a) * d);
      g.rotation.y = r() * 3;
      this.group.add(g);
    }
  }

  update(dt) {
    this.time += dt;
    this.seaMat.uniforms.time.value = this.time;
    for (const p of this.palms) p.sway.value = this.time;
    for (const s of this.smoke) {
      const u = s.userData;
      u.t = (u.t + dt / 26) % 1;
      const k = u.t;
      s.position.set(u.x + k * 14, u.y + k * 22, u.z - k * 4);
      s.scale.setScalar(4 + k * 16);
      s.material.opacity = Math.sin(Math.PI * k) * 0.55;
    }
  }
}

// Just south of a hole, between it and the camera while it's played: no palms there, or their
// fronds would hang over the bottom of the picture.
function inCameraBand(x, z) {
  for (let n = 0; n < HOLE_COUNT; n++) {
    const o = holeOffset(n), h = holes()[n];
    if (Math.abs(x - o.x) < h.W / 2 + 4 && z > o.z + h.H / 2 - 1 && z < o.z + h.H / 2 + 8) return true;
  }
  return false;
}

const smooth = (a, b, v) => {
  const t = Math.max(0, Math.min(1, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Pushes a round geometry's points in and out a little, for bushes and rocks.
function lumpy(geo, r, amount) {
  const p = geo.attributes.position;
  const seen = new Map(); // shared corners move together, so there are no cracks
  for (let i = 0; i < p.count; i++) {
    const key = `${p.getX(i).toFixed(3)},${p.getY(i).toFixed(3)},${p.getZ(i).toFixed(3)}`;
    if (!seen.has(key)) seen.set(key, 1 + (r() - 0.5) * 2 * amount);
    const k = seen.get(key);
    p.setXYZ(i, p.getX(i) * k, p.getY(i) * k, p.getZ(i) * k);
  }
  geo.computeVertexNormals();
  return geo;
}

// A shrub: a few overlapping domes of leaves, gently uneven (smooth, so it reads as foliage).
function shrubGeometry(r) {
  const b = new GeoBuilder();
  const ball = new THREE.SphereGeometry(1, 18, 12);
  const lobes = [[0, 0.55, 0, 1]];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + r() * 0.8;
    lobes.push([Math.cos(a) * 0.55, 0.35 + r() * 0.2, Math.sin(a) * 0.55, 0.6 + r() * 0.25]);
  }
  for (const [x, y, z, s] of lobes) b.add(ball, new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion(), new THREE.Vector3(s, s * 0.85, s)));
  const geo = b.build();
  const p = geo.attributes.position;
  for (let i = 0; i < p.count; i++) {
    const x = p.getX(i), y = p.getY(i), z = p.getZ(i);
    const k = 1 + 0.07 * Math.sin(x * 7.1 + y * 3.3) * Math.sin(z * 6.3 + x * 2.1) + 0.04 * Math.sin(y * 11 + z * 9);
    p.setXYZ(i, x * k, Math.max(0, y) * k, z * k);
  }
  geo.computeVertexNormals();
  return geo;
}

function smokeTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 128;
  const g = c.getContext("2d");
  const r = rand(5);
  for (let i = 0; i < 14; i++) {
    const x = 34 + r() * 60, y = 34 + r() * 60, rad = 18 + r() * 26;
    const rg = g.createRadialGradient(x, y, 0, x, y, rad);
    rg.addColorStop(0, "rgba(255,255,255,0.35)");
    rg.addColorStop(1, "rgba(255,255,255,0)");
    g.fillStyle = rg;
    g.fillRect(0, 0, 128, 128);
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

// One coconut palm: a trunk curving up from the ground (rings of bark, thinner towards the top),
// a few coconuts, and a crown of arching fronds. Returns { trunk, fronds, crown }.
function palmGeometry(kind, r) {
  const height = [4.2, 3.4, 5.0][kind];
  const bend = [1.1, 0.6, 1.6][kind];
  const trunk = new GeoBuilder();
  const N = 12, SIDES = 7;
  const at = (k) => new THREE.Vector3(bend * k * k, height * k, 0); // leans along +x
  let crown = null;
  for (let i = 0; i <= N; i++) {
    const k = i / N, c = at(k);
    const rad = 0.17 - 0.07 * k + (i % 2 ? 0.012 : 0); // the ring bumps of old leaf scars
    for (let s = 0; s <= SIDES; s++) {
      const a = (s / SIDES) * Math.PI * 2;
      trunk.vert(c.x + Math.cos(a) * rad, c.y, c.z + Math.sin(a) * rad, s / SIDES, k * height * 1.4, Math.cos(a), 0, Math.sin(a));
    }
    if (i > 0) {
      for (let s = 0; s < SIDES; s++) {
        const a0 = (i - 1) * (SIDES + 1) + s, a1 = i * (SIDES + 1) + s;
        trunk.tri(a0, a1, a0 + 1);
        trunk.tri(a0 + 1, a1, a1 + 1);
      }
    }
    if (i === N) crown = c.clone();
  }
  const nut = new THREE.SphereGeometry(0.11, 8, 6);
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2 + 0.4;
    trunk.add(nut, new THREE.Matrix4().makeTranslation(crown.x + Math.cos(a) * 0.14, crown.y - 0.16, crown.z + Math.sin(a) * 0.14));
  }
  const fronds = new GeoBuilder();
  const count = 9;
  for (let f = 0; f < count; f++) {
    const yaw = (f / count) * Math.PI * 2 + r() * 0.3;
    const len = 1.9 + r() * 0.6, droop = 0.9 + r() * 0.5, rise = 0.35 + r() * 0.25;
    const dir = new THREE.Vector3(Math.cos(yaw), 0, Math.sin(yaw));
    const side = new THREE.Vector3(-dir.z, 0, dir.x);
    const base = fronds.count;
    const S = 9;
    for (let i = 0; i <= S; i++) {
      const k = i / S;
      const along = dir.clone().multiplyScalar(len * k);
      const y = rise * Math.sin(k * Math.PI * 0.6) - droop * k * k;
      const w = 0.32 * Math.sin(Math.PI * Math.min(1, k * 1.15 + 0.08));
      for (const sgn of [-1, 1]) {
        const p = crown.clone().add(along).addScaledVector(side, sgn * w);
        p.y += y - 0.05 * w; // the edges a little lower than the midrib: a slight V
        fronds.vert(p.x, p.y, p.z, k, sgn < 0 ? 0 : 1, 0, 1, 0);
      }
      if (i > 0) {
        const a = base + (i - 1) * 2, b = base + i * 2;
        fronds.tri(a, b, a + 1);
        fronds.tri(a + 1, b, b + 1);
      }
    }
  }
  const fg = fronds.build();
  fg.computeVertexNormals();
  return { trunk: trunk.build(), fronds: fg, crown };
}
