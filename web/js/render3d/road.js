// The circuit itself: asphalt with painted lines, kerbs on the corners, gravel run-off, steel
// barriers where the simulation's walls are, a bridge (with pillars) where the track crosses
// itself, and the start line under a gantry. All textures are drawn in code.
import * as THREE from "three";
import { canvasTex, noiseCanvas, normalFromHeight, rand, meshGeometry } from "./util.js";
import { BRIDGE_HEIGHT } from "./track-geo.js";

const ROAD_V = 36; // metres of road per repeat of the asphalt picture

// Shared materials (made once per page; tracks reuse them).
let mats = null;
function materials() {
  if (mats) return mats;
  const asphaltH = noiseCanvas(512, 512, 5, (g, w, h, r) => {
    g.fillStyle = "#808080";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 26000; i++) {
      const v = 90 + r() * 90;
      g.fillStyle = `rgb(${v},${v},${v})`;
      const s = 1 + r() * 2.2;
      g.fillRect(r() * w, r() * h, s, s);
    }
  });
  const map = canvasTex(512, 2048, (g, w, h) => {
    const r = rand(9);
    g.fillStyle = "#2c2d30";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 60000; i++) {
      const v = 30 + r() * 38;
      g.fillStyle = `rgba(${v},${v},${v + 3},0.9)`;
      g.fillRect(r() * w, r() * h, 1 + r() * 2, 1 + r() * 2);
    }
    // A darker, tyre-worn racing line on each side of the middle.
    const lg = g.createLinearGradient(0, 0, w, 0);
    lg.addColorStop(0.18, "rgba(10,10,12,0)"); lg.addColorStop(0.32, "rgba(10,10,12,.35)"); lg.addColorStop(0.46, "rgba(10,10,12,0)");
    lg.addColorStop(0.56, "rgba(10,10,12,0)"); lg.addColorStop(0.7, "rgba(10,10,12,.3)"); lg.addColorStop(0.84, "rgba(10,10,12,0)");
    g.fillStyle = lg;
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 6; i++) { g.fillStyle = "rgba(20,20,22,.55)"; g.fillRect(r() * w * 0.8, r() * h, 40 + r() * 80, 60 + r() * 160); }
    g.strokeStyle = "rgba(12,12,14,.7)";
    g.lineWidth = 1.3;
    for (let i = 0; i < 18; i++) {
      let x = r() * w, y = r() * h;
      g.beginPath();
      g.moveTo(x, y);
      for (let k = 0; k < 8; k++) { x += (r() - 0.5) * 30; y += r() * 26; g.lineTo(x, y); }
      g.stroke();
    }
    // Paint: solid white edge lines and a dashed centre line.
    g.fillStyle = "rgba(236,236,232,.92)";
    g.fillRect(10, 0, 9, h);
    g.fillRect(w - 19, 0, 9, h);
    for (let y = 0; y < h; y += 256) g.fillRect(w / 2 - 4, y, 8, 128);
  });
  const rough = canvasTex(256, 256, (g, w, h) => {
    const r = rand(17);
    g.fillStyle = "#c8c8c8";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 5000; i++) { const v = 150 + r() * 100; g.fillStyle = `rgb(${v},${v},${v})`; g.fillRect(r() * w, r() * h, 2, 2); }
  }, { repeat: true, srgb: false });
  // Wet: dark puddles reflect much more.
  const wet = canvasTex(256, 256, (g, w, h) => {
    const r = rand(23);
    g.fillStyle = "#5a5a5a";
    g.fillRect(0, 0, w, h);
    for (let i = 0; i < 30; i++) {
      const x = r() * w, y = r() * h, rad = 12 + r() * 46;
      const rg = g.createRadialGradient(x, y, 0, x, y, rad);
      rg.addColorStop(0, "#0c0c0c");
      rg.addColorStop(1, "rgba(90,90,90,0)");
      g.fillStyle = rg;
      g.beginPath(); g.arc(x, y, rad, 0, 7); g.fill();
    }
  }, { repeat: true, srgb: false });
  const normal = normalFromHeight(asphaltH, 1.6);
  map.wrapT = THREE.RepeatWrapping;
  normal.repeat.set(4, 6);
  rough.repeat.set(4, 6);
  wet.repeat.set(4, 6);
  const road = new THREE.MeshStandardMaterial({ map, normalMap: normal, normalScale: new THREE.Vector2(0.6, 0.6), roughnessMap: rough, roughness: 0.95 });
  const gravel = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 256, (g, w, h) => {
      const r = rand(41);
      g.fillStyle = "#a89a80";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 16000; i++) { const v = 120 + r() * 90; g.fillStyle = `rgb(${v},${v - 10},${v - 30})`; g.fillRect(r() * w, r() * h, 2, 2); }
    }, { repeat: true }),
    roughness: 1,
  });
  const steel = new THREE.MeshStandardMaterial({ color: 0xb9bec4, metalness: 0.85, roughness: 0.35, side: THREE.DoubleSide });
  const concrete = new THREE.MeshStandardMaterial({
    map: canvasTex(256, 256, (g, w, h) => {
      const r = rand(51);
      g.fillStyle = "#9a9890";
      g.fillRect(0, 0, w, h);
      for (let i = 0; i < 9000; i++) { const v = 130 + r() * 50; g.fillStyle = `rgba(${v},${v},${v - 6},.6)`; g.fillRect(r() * w, r() * h, 2, 2); }
    }, { repeat: true }),
    roughness: 0.9,
    side: THREE.DoubleSide,
  });
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2e35, metalness: 0.6, roughness: 0.4 });
  const tyre = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.9 });
  mats = { road, rough, wet, gravel, steel, concrete, dark, tyre };
  return mats;
}

// Builds the circuit into a group. Returns { group, setWet(on) }.
export function buildRoad(geo, theme = {}) {
  const m = materials();
  const group = new THREE.Group();
  const { n, half, pts, nrm, tan, turn } = geo;
  const add = (mesh, shadows = true) => { mesh.receiveShadow = shadows; group.add(mesh); return mesh; };

  // Asphalt (a little above the ground so they never flicker into each other).
  add(new THREE.Mesh(geo.ribbon(half, -half, 0.03, ROAD_V), m.road));

  // Kerbs: on the outside of corners, in the track's kerb colour and white.
  const kerbColor = theme.kerb || "#c8281f";
  const kerbMat = new THREE.MeshStandardMaterial({
    map: canvasTex(64, 256, (g, w, h) => {
      for (let y = 0; y < h; y += 64) { g.fillStyle = kerbColor; g.fillRect(0, y, w, 32); g.fillStyle = "#ececec"; g.fillRect(0, y + 32, w, 32); }
    }, { repeat: true }),
    roughness: 0.55,
    side: THREE.DoubleSide,
  });
  const corner = (i, min) => Math.abs(turn[i]) > min;
  for (const side of [1, -1]) {
    // Outside of a corner: turn > 0 bends one way, so the outside is the other side.
    const outside = (i) => corner(i, 0.05) && Math.sign(turn[i]) === -side;
    add(new THREE.Mesh(geo.ribbon(side * half, side * (half + 1.3), 0.05, 6, { only: outside, yB: 0.12 }), kerbMat));
    // Gravel traps beyond the kerb on sharper corners (not up on the bridge).
    const trap = (i) => corner(i, 0.1) && Math.sign(turn[i]) === -side && geo.height[i] < 0.1;
    add(new THREE.Mesh(geo.ribbon(side * (half + 1.3), side * (geo.wall - 0.5), 0.025, 8, { only: trap }), m.gravel));
  }
  m.gravel.map.repeat.set(2, 1);

  // Steel barriers on posts, at the simulation's wall (a car's half-width further out, so cars
  // touch them rather than sink in). None where another stretch of road is close by.
  const barrierOff = geo.wall + 1.0;
  const wallOk = [1, -1].map((s) => pts.map((_, i) => geo.wallAt(i, s * barrierOff)));
  const tmp = new THREE.Object3D();
  for (const [k, side] of [[0, 1], [1, -1]]) {
    const ok = (i) => wallOk[k][i] && wallOk[k][(i + 1) % n];
    const rail = (y0, y1) => {
      const pos = [], idx = [];
      let c = 0;
      for (let i = 0; i < n; i++) {
        if (!ok(i)) continue;
        for (const j of [i, (i + 1) % n]) {
          const p = pts[j], nn = nrm[j];
          const x = p.x + nn.x * side * barrierOff, z = p.z + nn.z * side * barrierOff;
          pos.push(x, p.y + y0, z, x, p.y + y1, z);
        }
        idx.push(c, c + 2, c + 1, c + 1, c + 2, c + 3);
        c += 4;
      }
      const mesh = add(new THREE.Mesh(meshGeometry(pos, null, idx), m.steel));
      mesh.castShadow = true;
    };
    rail(0.45, 0.8);
    rail(0.15, 0.35);
  }
  {
    const step = 4;
    const posts = new THREE.InstancedMesh(new THREE.BoxGeometry(0.12, 0.85, 0.12), m.steel, Math.ceil(n / step) * 2);
    let c = 0;
    for (let i = 0; i < n; i += step) {
      for (const [k, s] of [[0, 1], [1, -1]]) {
        if (!wallOk[k][i]) continue;
        const p = pts[i], nn = nrm[i];
        tmp.position.set(p.x + nn.x * s * (barrierOff + 0.12), p.y + 0.42, p.z + nn.z * s * (barrierOff + 0.12));
        tmp.updateMatrix();
        posts.setMatrixAt(c++, tmp.matrix);
      }
    }
    posts.count = c;
    posts.castShadow = true;
    group.add(posts);
  }
  // Tyre walls in front of the barrier on the outside of the tightest corners.
  {
    const tyreGeo = new THREE.TorusGeometry(0.42, 0.2, 8, 14);
    tyreGeo.rotateX(Math.PI / 2);
    const tyres = new THREE.InstancedMesh(tyreGeo, m.tyre, 1800);
    const col = new THREE.Color();
    let c = 0;
    for (let i = 0; i < n && c < 1790; i += 2) {
      if (Math.abs(turn[i]) < 0.13 || geo.height[i] > 0.1) continue;
      const s = turn[i] > 0 ? -1 : 1, k = s === 1 ? 0 : 1;
      if (!wallOk[k][i]) continue;
      const p = pts[i], nn = nrm[i];
      for (let lvl = 0; lvl < 3; lvl++) {
        tmp.position.set(p.x + nn.x * s * (barrierOff - 0.6), 0.2 + lvl * 0.4, p.z + nn.z * s * (barrierOff - 0.6));
        tmp.updateMatrix();
        tyres.setMatrixAt(c, tmp.matrix);
        tyres.setColorAt(c, col.set(lvl === 1 && (i / 2) % 2 ? 0xd8d8d8 : 0x141416));
        c++;
      }
    }
    tyres.count = c;
    tyres.castShadow = true;
    group.add(tyres);
  }

  // Bridge: a raised deck with parapets, solid embankments on the ramps, pillars where the other
  // road passes underneath.
  if (geo.track.bridge) {
    const up = (i) => geo.height[i] > 0.05 || geo.height[(i + 1) % n] > 0.05;
    const deck = geo.wall + 1.4;
    for (const s of [1, -1]) {
      add(new THREE.Mesh(geo.ribbon(s * half, s * deck, 0.02, 8, { only: up }), m.concrete));
      // Parapet walls along the edges.
      const pos = [], idx = [];
      let c = 0;
      for (let i = 0; i < n; i++) {
        if (!up(i)) continue;
        for (const j of [i, (i + 1) % n]) {
          const p = pts[j], nn = nrm[j];
          const x = p.x + nn.x * s * deck, z = p.z + nn.z * s * deck;
          // Over the crossing the side is open (pillars hold it up); on the ramps it's an embankment.
          const full = geo.height[j] < BRIDGE_HEIGHT - 0.05;
          pos.push(x, full ? 0 : p.y - 1.2, z, x, p.y + 1.0, z);
        }
        idx.push(c, c + 2, c + 1, c + 1, c + 2, c + 3);
        c += 4;
      }
      const wall = add(new THREE.Mesh(meshGeometry(pos, null, idx), m.concrete));
      wall.castShadow = true;
    }
    // Underside of the deck.
    const under = new THREE.Mesh(geo.ribbon(deck, -deck, -1.2, 8, { only: (i) => geo.height[i] >= BRIDGE_HEIGHT - 0.05 }), m.concrete);
    under.geometry.index.array.reverse();
    under.geometry.computeVertexNormals();
    add(under);
    // Pillars: in pairs across the deck, skipping any spot on the road below.
    const pillarGeo = new THREE.CylinderGeometry(0.7, 0.8, 1, 12);
    const pillars = new THREE.InstancedMesh(pillarGeo, m.concrete, 200);
    let c = 0;
    for (let i = 0; i < n && c < 196; i += 6) {
      if (geo.height[i] < BRIDGE_HEIGHT - 0.05) continue;
      for (const off of [-deck + 1, 0, deck - 1]) {
        const p = pts[i], nn = nrm[i];
        const x = p.x + nn.x * off, z = p.z + nn.z * off;
        if (lowerRoadNear(geo, x, z)) continue;
        tmp.position.set(x, (p.y - 1.2) / 2, z);
        tmp.scale.set(1, p.y - 1.2, 1);
        tmp.updateMatrix();
        pillars.setMatrixAt(c++, tmp.matrix);
      }
    }
    tmp.scale.set(1, 1, 1);
    pillars.count = c;
    pillars.castShadow = true;
    group.add(pillars);
  }

  // Start/finish: chequered line and a gantry across the road.
  {
    const p = pts[0], nn = nrm[0], t = tan[0];
    const lineGeo = new THREE.PlaneGeometry(2 * half, 1.4);
    lineGeo.rotateX(-Math.PI / 2);
    const line = new THREE.Mesh(lineGeo, new THREE.MeshStandardMaterial({
      map: canvasTex(256, 32, (c, w, h) => {
        for (let x = 0; x < w; x += 16) for (let y = 0; y < h; y += 16) { c.fillStyle = ((x + y) / 16) % 2 ? "#151515" : "#eeeeee"; c.fillRect(x, y, 16, 16); }
      }),
      roughness: 0.6,
    }));
    line.rotation.y = Math.atan2(-nn.z, nn.x);
    line.position.set(p.x, p.y + 0.045, p.z);
    add(line);
    const g = new THREE.Group();
    const span = half + 2.5;
    for (const s of [-1, 1]) {
      const leg = new THREE.Mesh(new THREE.BoxGeometry(0.7, 8, 0.7), m.dark);
      leg.position.set(nn.x * s * span, 4, nn.z * s * span);
      leg.castShadow = true;
      g.add(leg);
    }
    const yaw = Math.atan2(t.x, t.z);
    const beam = new THREE.Mesh(new THREE.BoxGeometry(2 * span + 0.7, 1.4, 0.9), m.dark);
    beam.position.y = 8;
    beam.rotation.y = yaw; // the long side goes across the road
    beam.castShadow = true;
    g.add(beam);
    const title = `TILT RACERS · ${(geo.track.name || "GRAND PRIX").toUpperCase()}`;
    const bannerMat = new THREE.MeshBasicMaterial({
      map: canvasTex(1024, 64, (c, w, h) => {
        c.fillStyle = "#101418";
        c.fillRect(0, 0, w, h);
        c.font = "800 40px 'Bricolage Grotesque', system-ui, sans-serif";
        c.textAlign = "center";
        c.textBaseline = "middle";
        c.fillStyle = "#f2f2f2";
        c.fillText(title, w / 2, h / 2 + 2);
      }),
    });
    // One banner on each face of the beam, so it reads the right way round from both sides.
    for (const s of [-1, 1]) {
      const banner = new THREE.Mesh(new THREE.PlaneGeometry(2 * span, 1.15), bannerMat);
      banner.position.set(t.x * s * 0.47, 8, t.z * s * 0.47);
      banner.rotation.y = s < 0 ? yaw + Math.PI : yaw;
      g.add(banner);
    }
    // Start lights: five red lamps that the countdown switches on.
    const lamps = [];
    for (let k = 0; k < 5; k++) {
      const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.28, 12, 8), new THREE.MeshBasicMaterial({ color: 0x220404 }));
      const along = (k - 2) * 0.9;
      lamp.position.set(nn.x * along - t.x * 0.6, 9.15, nn.z * along - t.z * 0.6);
      g.add(lamp);
      lamps.push(lamp);
    }
    g.position.set(p.x, p.y, p.z);
    group.add(g);
    group.userData.startLamps = lamps;
  }

  return {
    group,
    // Rain makes the road shiny with puddles.
    setWet(on) {
      m.road.roughnessMap = on ? m.wet : m.rough;
      m.road.roughness = on ? 0.55 : 0.95;
      m.road.metalness = on ? 0.15 : 0;
      m.road.needsUpdate = true;
    },
    // The start lights: lit = how many are on (0..5); green = all green (GO).
    setLights(lit, green) {
      group.userData.startLamps.forEach((l, k) => l.material.color.set(green ? 0x30ff60 : k < lit ? 0xff2020 : 0x220404));
    },
  };
}

// Is (x, z) on the road under the bridge (a stretch that isn't raised)?
function lowerRoadNear(geo, x, z) {
  for (let i = 0; i < geo.n; i++) {
    if (geo.height[i] > 0.05) continue;
    const p = geo.pts[i];
    if ((p.x - x) ** 2 + (p.z - z) ** 2 < (geo.half + 1.5) ** 2) return true;
  }
  return false;
}
