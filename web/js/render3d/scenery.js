// Everything around the circuit: grass, a harbor with containers, cranes and boats, a city
// skyline whose windows light up at night, trees, street lights and a grandstand.
// It's placed around whatever track is loaded, keeping clear of the road.
import * as THREE from "three";
import { Water } from "three/addons/objects/Water.js";
import { canvasTex, noiseCanvas, normalFromHeight, rand } from "./util.js";

const tmp = new THREE.Object3D();

function grassMaterial() {
  const h = noiseCanvas(512, 512, 31, (g, w, hh, r) => {
    g.fillStyle = "#777";
    g.fillRect(0, 0, w, hh);
    for (let i = 0; i < 40000; i++) {
      const v = 60 + r() * 140;
      g.strokeStyle = `rgb(${v},${v},${v})`;
      const x = r() * w, y = r() * hh;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 5); g.stroke();
    }
  });
  const map = canvasTex(512, 512, (g, w, hh) => {
    const r = rand(37);
    g.fillStyle = "#4a6b2c";
    g.fillRect(0, 0, w, hh);
    for (let i = 0; i < 50000; i++) {
      const gr = 70 + r() * 70, rr = 40 + r() * 50;
      g.strokeStyle = `rgba(${rr},${gr},${25 + r() * 25},.8)`;
      const x = r() * w, y = r() * hh;
      g.beginPath(); g.moveTo(x, y); g.lineTo(x + (r() - 0.5) * 3, y - 2 - r() * 5); g.stroke();
    }
    for (let i = 0; i < 30; i++) {
      const x = r() * w, y = r() * hh, rad = 20 + r() * 60;
      const rg = g.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, `rgba(${110 + r() * 40},${100 + r() * 30},40,.25)`);
      rg.addColorStop(1, "rgba(0,0,0,0)");
      g.fillStyle = rg;
      g.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }, { repeat: true });
  map.repeat.set(300, 300);
  const normal = normalFromHeight(h, 2.2);
  normal.repeat.set(300, 300);
  return new THREE.MeshStandardMaterial({ map, normalMap: normal, roughness: 1 });
}

function facade(seed, base, glass) {
  const r = rand(seed);
  const map = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = base;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 3000; i++) { g.fillStyle = `rgba(0,0,0,${r() * 0.06})`; g.fillRect(r() * w, r() * h, 3, 3); }
    for (let y = 8; y < h - 8; y += 24) {
      g.fillStyle = "rgba(0,0,0,.18)";
      g.fillRect(0, y + 18, w, 2);
      for (let x = 8; x < w - 8; x += 20) {
        g.fillStyle = glass;
        g.fillRect(x, y, 14, 16);
        g.fillStyle = "rgba(255,255,255,.12)";
        g.fillRect(x, y, 14, 3);
      }
    }
  });
  const lit = canvasTex(256, 512, (g, w, h) => {
    g.fillStyle = "#000";
    g.fillRect(0, 0, w, h);
    for (let y = 8; y < h - 8; y += 24) {
      for (let x = 8; x < w - 8; x += 20) {
        if (r() < 0.35) {
          g.fillStyle = r() < 0.8 ? `rgb(255,${200 + r() * 40},${140 + r() * 50})` : "rgb(200,225,255)";
          g.fillRect(x, y, 14, 16);
        }
      }
    }
  });
  return { map, lit };
}

// Builds the scenery for a track. Returns the group and the parts that change with the
// time of day and the weather.
export function buildScenery(geo, { seed = 1 } = {}) {
  const group = new THREE.Group();
  const r = rand(seed * 7919 + 11);
  const b = geo.bounds;
  const cx = (b.min.x + b.max.x) / 2;
  const clear = geo.wall + 3; // keep scenery this far from the road's centreline

  // Ground
  const ground = new THREE.Mesh(new THREE.PlaneGeometry(3000, 3000), grassMaterial());
  ground.rotation.x = -Math.PI / 2;
  // Sit a little below the road and push it back in the depth test, so the thin road never
  // flickers or vanishes under the grass (some graphics chips have little depth precision).
  ground.position.y = -0.06;
  ground.material.polygonOffset = true;
  ground.material.polygonOffsetFactor = 2;
  ground.material.polygonOffsetUnits = 4;
  ground.receiveShadow = true;
  group.add(ground);

  // ---------- Harbor along the top edge of the map ----------
  const harborZ = b.min.z - 75; // the quay edge; water beyond it
  const concrete = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 256, (g, w, h) => {
      const rr = rand(51);
      g.fillStyle = "#9a9890";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { const v = 130 + rr() * 50; g.fillStyle = `rgba(${v},${v},${v - 6},.6)`; g.fillRect(rr() * w, rr() * h, 2, 2); }
      g.strokeStyle = "rgba(60,60,60,.5)";
      for (let x = 0; x < w; x += 64) { g.beginPath(); g.moveTo(x, 0); g.lineTo(x, h); g.stroke(); }
    }, { repeat: true }),
    roughness: 0.9,
  });
  concrete.map.repeat.set(60, 4);
  const quay = new THREE.Mesh(new THREE.BoxGeometry(1600, 3, 56), concrete);
  quay.position.set(cx, -1.47, harborZ + 28);
  quay.receiveShadow = true;
  group.add(quay);
  const waterFallback = new THREE.Mesh(new THREE.PlaneGeometry(3000, 1400), new THREE.MeshStandardMaterial({ color: 0x0e3240, roughness: 0.08, metalness: 0.2 }));
  waterFallback.rotation.x = -Math.PI / 2;
  waterFallback.position.set(cx, -1.2, harborZ - 700);
  group.add(waterFallback);
  {
    const bollards = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.3, 0.35, 0.8, 10), new THREE.MeshStandardMaterial({ color: 0x23262b, metalness: 0.6, roughness: 0.4 }), 80);
    for (let i = 0; i < 80; i++) { tmp.position.set(cx - 790 + i * 20, 0.4, harborZ + 1.5); tmp.updateMatrix(); bollards.setMatrixAt(i, tmp.matrix); }
    group.add(bollards);
  }
  // Shipping containers stacked on the quay.
  {
    const ribbed = canvasTex(256, 64, (g, w, h) => {
      g.fillStyle = "#fff";
      g.fillRect(0, 0, w, h);
      for (let x = 0; x < w; x += 8) { g.fillStyle = "rgba(0,0,0,.18)"; g.fillRect(x, 0, 3, h); }
      g.fillStyle = "rgba(0,0,0,.25)";
      g.fillRect(0, 0, w, 3);
      g.fillRect(0, h - 3, w, 3);
    }, { srgb: false });
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(12.2, 2.6, 2.45), new THREE.MeshStandardMaterial({ map: ribbed, roughness: 0.7, metalness: 0.3 }), 700);
    const cols = [0xb8432f, 0x2a5d8f, 0xd3a43a, 0x3f7a4a, 0x8a8f95, 0xc96a2b, 0x5b3f78, 0xe6e2d8];
    const col = new THREE.Color();
    let c = 0;
    for (let bx = cx - 420; bx < cx + 420 && c < 690; bx += 15) {
      for (let row = 0; row < 6 && c < 690; row++) {
        const z = harborZ + 12 + row * 3.1;
        if (geo.distToRoad(bx, z) < clear + 6) continue;
        const stack = 1 + Math.floor(r() * 4);
        for (let k = 0; k < stack && c < 690; k++) {
          tmp.position.set(bx + (r() - 0.5) * 0.6, 1.3 + k * 2.62, z);
          tmp.rotation.set(0, (r() - 0.5) * 0.02, 0);
          tmp.updateMatrix();
          im.setMatrixAt(c, tmp.matrix);
          im.setColorAt(c, col.set(cols[Math.floor(r() * cols.length)]));
          c++;
        }
      }
    }
    tmp.rotation.set(0, 0, 0);
    im.count = c;
    im.castShadow = im.receiveShadow = true;
    group.add(im);
  }
  // Container cranes with blinking red beacons.
  const paint = new THREE.MeshStandardMaterial({ color: 0xc9442a, roughness: 0.6, metalness: 0.3 });
  const beacons = [];
  for (const dx of [-300, -170, 150, 290]) {
    const g = new THREE.Group();
    const leg = new THREE.BoxGeometry(1.4, 46, 1.4);
    for (const [lx, lz] of [[-9, -8], [9, -8], [-9, 10], [9, 10]]) {
      const m = new THREE.Mesh(leg, paint);
      m.position.set(lx, 23, lz);
      m.castShadow = true;
      g.add(m);
    }
    const beam = new THREE.Mesh(new THREE.BoxGeometry(3, 3, 90), paint);
    beam.position.set(0, 46, -18);
    beam.castShadow = true;
    g.add(beam);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(5, 4, 5), new THREE.MeshStandardMaterial({ color: 0xe8e8e0, roughness: 0.6 }));
    cab.position.set(0, 42, -22);
    g.add(cab);
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.6, 8, 8), new THREE.MeshBasicMaterial({ color: 0xff3020 }));
    lamp.position.set(0, 48, -62);
    g.add(lamp);
    beacons.push(lamp);
    g.position.set(cx + dx, 0, harborZ + 14);
    group.add(g);
  }
  // Boats, bobbing on the water.
  const boats = [];
  const boat = (x, z, len, color, rot) => {
    const g = new THREE.Group();
    const s = new THREE.Shape();
    s.moveTo(-len / 2, 0);
    s.lineTo(len / 2 - len * 0.18, 0);
    s.quadraticCurveTo(len / 2, 0, len / 2 + len * 0.05, len * 0.12);
    s.lineTo(-len / 2, len * 0.12);
    s.lineTo(-len / 2, 0);
    const hull = new THREE.Mesh(new THREE.ExtrudeGeometry(s, { depth: len * 0.22, bevelEnabled: true, bevelSize: 0.3, bevelThickness: 0.3 }), new THREE.MeshStandardMaterial({ color, roughness: 0.5 }));
    hull.position.set(0, -len * 0.04, -len * 0.11);
    g.add(hull);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(len * 0.35, len * 0.1, len * 0.16), new THREE.MeshStandardMaterial({ color: 0xf1f1ec, roughness: 0.6 }));
    deck.position.set(-len * 0.12, len * 0.17, 0);
    g.add(deck);
    g.position.set(x, -1.1, z);
    g.rotation.y = rot;
    g.userData.bob = r() * 6;
    group.add(g);
    boats.push(g);
  };
  boat(cx - 120, harborZ - 14, 26, 0x2b3f5a, 0);
  boat(cx + 60, harborZ - 14, 18, 0xeeeeee, 0);
  boat(cx + 240, harborZ - 120, 60, 0x7a1f1f, 0.3);
  boat(cx - 260, harborZ - 200, 40, 0x1f3f2f, -0.4);
  boat(cx + 20, harborZ - 340, 120, 0x3a3f46, 0.1);

  // ---------- City: suburbs near the track, towers downtown beyond the bottom edge ----------
  const facades = [facade(3, "#b9b3a6", "#3c4a58"), facade(7, "#8d949b", "#2b3a4a"), facade(13, "#d8cdb8", "#4a5560"), facade(19, "#6d6660", "#25303b")];
  const buildingMats = facades.map((f) => new THREE.MeshStandardMaterial({ map: f.map, emissiveMap: f.lit, emissive: 0xffffff, emissiveIntensity: 0, roughness: 0.75, metalness: 0.1 }));
  buildingMats.push(new THREE.MeshStandardMaterial({ color: 0x4f6b82, metalness: 0.9, roughness: 0.08, emissiveMap: facades[1].lit, emissive: 0xffffff, emissiveIntensity: 0 }));
  {
    const lists = buildingMats.map(() => []);
    const downtown = new THREE.Vector2(cx + 40, b.max.z + 230);
    let count = 0;
    for (let tries = 0; tries < 5000 && count < 460; tries++) {
      const x = cx + (r() - 0.5) * 1300, z = harborZ + 70 + r() * 900;
      if (geo.distToRoad(x, z) < clear + 30) continue;
      const core = Math.hypot(x - downtown.x, z - downtown.y) < 260;
      const h = core ? 30 + r() * 120 : 8 + r() * 22;
      const w = 14 + r() * 22, d = 14 + r() * 22;
      const m = core && r() < 0.45 ? 4 : Math.floor(r() * 4);
      lists[m].push([x, z, w, h, d, Math.round(r() * 4) * (Math.PI / 2) + (r() - 0.5) * 0.2]);
      count++;
    }
    lists.forEach((list, mi) => {
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1), buildingMats[mi], list.length);
      list.forEach(([x, z, w, h, d, rot], i) => {
        tmp.position.set(x, h / 2, z);
        tmp.rotation.set(0, rot, 0);
        tmp.scale.set(w, h, d);
        tmp.updateMatrix();
        im.setMatrixAt(i, tmp.matrix);
      });
      im.castShadow = im.receiveShadow = true;
      group.add(im);
    });
    tmp.rotation.set(0, 0, 0);
    tmp.scale.set(1, 1, 1);
  }

  // ---------- Trees, in the infield and along the outside ----------
  {
    const spots = [];
    for (let tries = 0; tries < 12000 && spots.length < 700; tries++) {
      const x = cx + (r() - 0.5) * 700, z = harborZ + 70 + r() * 420;
      const d = geo.distToRoad(x, z);
      if (d < clear + 3 || d > 80) continue;
      spots.push([x, z, 0.8 + r() * 0.7, r()]);
    }
    const trunk = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.18, 0.28, 3, 6), new THREE.MeshStandardMaterial({ color: 0x4b3a2a, roughness: 1 }), spots.length);
    const crownGeo = new THREE.IcosahedronGeometry(2.3, 1);
    const pa = crownGeo.attributes.position;
    for (let i = 0; i < pa.count; i++) {
      const k = 0.85 + Math.sin(i * 12.9898) * 0.15;
      pa.setXYZ(i, pa.getX(i) * k, pa.getY(i) * k * 1.15, pa.getZ(i) * k);
    }
    crownGeo.computeVertexNormals();
    const crown = new THREE.InstancedMesh(crownGeo, new THREE.MeshStandardMaterial({ roughness: 0.9, flatShading: true }), spots.length * 2);
    const col = new THREE.Color();
    let c = 0;
    spots.forEach(([x, z, s, v], i) => {
      tmp.rotation.set(0, v * 6, 0);
      tmp.scale.setScalar(s);
      tmp.position.set(x, 1.5 * s, z);
      tmp.updateMatrix();
      trunk.setMatrixAt(i, tmp.matrix);
      for (let k = 0; k < 2; k++) {
        tmp.position.set(x + (k ? 0.8 : -0.4) * s, (3.6 + k * 1.3) * s, z + (k ? -0.5 : 0.4) * s);
        tmp.scale.setScalar(s * (k ? 0.75 : 1));
        tmp.updateMatrix();
        crown.setMatrixAt(c, tmp.matrix);
        crown.setColorAt(c, col.setHSL(0.24 + v * 0.08, 0.45, 0.22 + v * 0.1));
        c++;
      }
    });
    tmp.rotation.set(0, 0, 0);
    tmp.scale.set(1, 1, 1);
    trunk.castShadow = crown.castShadow = true;
    crown.receiveShadow = true;
    group.add(trunk, crown);
  }

  // ---------- Street lights along the outside of the barriers ----------
  const lampHeadMat = new THREE.MeshBasicMaterial({ color: 0x9a9a95 });
  const poolMat = new THREE.MeshBasicMaterial({
    map: canvasTex(128, 128, (g) => {
      const rg = g.createRadialGradient(64, 64, 0, 64, 64, 64);
      rg.addColorStop(0, "rgba(255,200,140,.6)");
      rg.addColorStop(1, "rgba(255,200,140,0)");
      g.fillStyle = rg;
      g.fillRect(0, 0, 128, 128);
    }),
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, opacity: 0,
  });
  {
    const STEP = Math.max(10, Math.round(30 / geo.seg)); // about every 30 m
    const max = Math.ceil(geo.n / STEP);
    const poleMat = new THREE.MeshStandardMaterial({ color: 0x5c626b, metalness: 0.7, roughness: 0.4 });
    const poles = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.12, 0.16, 10, 8), poleMat, max);
    const arms = new THREE.InstancedMesh(new THREE.BoxGeometry(4, 0.14, 0.14), poleMat, max);
    const heads = new THREE.InstancedMesh(new THREE.BoxGeometry(1.1, 0.18, 0.45), lampHeadMat, max);
    const pools = new THREE.InstancedMesh(new THREE.PlaneGeometry(18, 18), poolMat, max);
    let c = 0;
    for (let j = 0; j < max; j++) {
      const i = j * STEP;
      if (geo.height[i] > 0.05) continue; // not on the bridge
      let s = j % 2 ? 1 : -1;
      const off = geo.wall + 2.5;
      if (!geo.wallAt(i, s * off)) { s = -s; if (!geo.wallAt(i, s * off)) continue; }
      const p = geo.pts[i], nn = geo.nrm[i];
      const bx = p.x + nn.x * s * off, bz = p.z + nn.z * s * off;
      const yaw = Math.atan2(nn.x * s, nn.z * s);
      tmp.position.set(bx, 5, bz); tmp.rotation.set(0, 0, 0); tmp.updateMatrix(); poles.setMatrixAt(c, tmp.matrix);
      tmp.position.set(bx - nn.x * s * 2, 9.9, bz - nn.z * s * 2); tmp.rotation.set(0, yaw + Math.PI / 2, 0); tmp.updateMatrix(); arms.setMatrixAt(c, tmp.matrix);
      tmp.position.set(bx - nn.x * s * 3.7, 9.75, bz - nn.z * s * 3.7); tmp.updateMatrix(); heads.setMatrixAt(c, tmp.matrix);
      tmp.position.set(bx - nn.x * s * 7, 0.08, bz - nn.z * s * 7); tmp.rotation.set(-Math.PI / 2, 0, 0); tmp.updateMatrix(); pools.setMatrixAt(c, tmp.matrix);
      c++;
    }
    tmp.rotation.set(0, 0, 0);
    for (const im of [poles, arms, heads, pools]) im.count = c;
    poles.castShadow = true;
    group.add(poles, arms, heads, pools);
  }

  // ---------- Grandstand by the start line, with a crowd ----------
  {
    const k = (geo.n - Math.round(14 / geo.seg)) % geo.n; // a little before the line
    let s = 1;
    const off = geo.wall + 6;
    if (!geo.wallAt(k, off) || geo.distToRoad(geo.pts[k].x + geo.nrm[k].x * (off + 18), geo.pts[k].z + geo.nrm[k].z * (off + 18)) < off) s = -1;
    const sp = geo.pts[k], sn = geo.nrm[k].clone().multiplyScalar(s);
    const crowd = canvasTex(1024, 128, (c, w, h) => {
      const rr = rand(91);
      c.fillStyle = "#3a3f46";
      c.fillRect(0, 0, w, h);
      for (let i = 0; i < 1800; i++) {
        c.fillStyle = `hsl(${rr() * 360},${30 + rr() * 40}%,${30 + rr() * 35}%)`;
        const x = rr() * w, y = rr() * h;
        c.beginPath(); c.arc(x, y, 2.5, 0, 7); c.fill();
        c.fillStyle = "#d9b49a";
        c.beginPath(); c.arc(x, y - 3, 1.6, 0, 7); c.fill();
      }
    });
    const standMat = new THREE.MeshStandardMaterial({ map: crowd, roughness: 0.9 });
    const dark = new THREE.MeshStandardMaterial({ color: 0x2a2e35, metalness: 0.6, roughness: 0.4 });
    const stand = new THREE.Group();
    for (let row = 0; row < 8; row++) {
      const step = new THREE.Mesh(new THREE.BoxGeometry(60, 1, 2.2), standMat);
      step.position.set(0, 0.6 + row * 0.9, row * 2.2);
      step.castShadow = step.receiveShadow = true;
      stand.add(step);
    }
    const roof = new THREE.Mesh(new THREE.BoxGeometry(64, 0.4, 22), new THREE.MeshStandardMaterial({ color: 0xdedad2, roughness: 0.6 }));
    roof.position.set(0, 12, 8);
    roof.castShadow = true;
    stand.add(roof);
    for (const x of [-30, 0, 30]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(0.5, 12, 0.5), dark);
      col.position.set(x, 6, 18);
      stand.add(col);
    }
    stand.position.set(sp.x + sn.x * off, 0, sp.z + sn.z * off);
    stand.rotation.y = Math.atan2(sn.x, sn.z);
    group.add(stand);
  }

  let water = null;
  const parts = { group, buildingMats, lampHeadMat, poolMat, beacons, boats, waterFallback, harborZ, cx };
  // Real reflective water, once its ripple texture has loaded.
  parts.addWater = (normals, sunDir) => {
    water = new Water(new THREE.PlaneGeometry(3000, 1400), {
      textureWidth: 512, textureHeight: 512, waterNormals: normals, sunDirection: sunDir.clone().normalize(),
      sunColor: 0xffc890, waterColor: 0x0d3a4a, distortionScale: 2.6, fog: true,
    });
    water.rotation.x = -Math.PI / 2;
    water.position.set(cx, -1.2, harborZ - 700);
    group.add(water);
    waterFallback.visible = false;
    parts.water = water;
    return water;
  };
  parts.update = (time) => {
    if (water) water.material.uniforms.time.value = time * 0.6;
    for (const bt of boats) {
      bt.position.y = -1.1 + Math.sin(time * 0.9 + bt.userData.bob) * 0.15;
      bt.rotation.z = Math.sin(time * 0.7 + bt.userData.bob) * 0.02;
    }
    const blink = Math.sin(time * 3) > 0.6;
    for (const l of beacons) l.visible = blink;
  };
  return parts;
}
