// Small helpers shared by the 3D view: units, seeded random numbers and textures drawn in code.
import * as THREE from "three";
import { WORLD_W, WORLD_H } from "../sim/constants.js";

// The simulation works in "world units" on a 1600 × 900 map. One unit is 15 cm in 3D, so a car
// (CAR_R 16 units) is about 4.6 m long and a 124-unit road is about 18.6 m wide.
export const S = 0.15;
// Sim (x, y) → 3D (X, Z) in metres, with the middle of the map at the origin.
export const toX = (x) => (x - WORLD_W / 2) * S;
export const toZ = (y) => (y - WORLD_H / 2) * S;
// Sim speed (units/s) → km/h for the speedometer.
export const kmh = (v) => Math.abs(v) * S * 3.6;

// Seeded random numbers, so the scenery is the same every time a track loads.
export function rand(seed) {
  let s = seed >>> 0;
  return () => ((s = (s * 1664525 + 1013904223) >>> 0) / 4294967296);
}

let maxAniso = 4;
export const setMaxAnisotropy = (n) => { maxAniso = n; };

// A texture drawn on a 2D canvas.
export function canvasTex(w, h, draw, { repeat = false, srgb = true } = {}) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h);
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// A canvas filled with seeded noise, used as a height map for normal maps.
export function noiseCanvas(w, h, seed, draw) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  draw(c.getContext("2d"), w, h, rand(seed));
  return c;
}

// Turns a greyscale height canvas into a normal map: bumpy asphalt, grass and concrete that
// catch the light without any image files.
export function normalFromHeight(src, strength = 2) {
  const w = src.width, h = src.height;
  const d = src.getContext("2d").getImageData(0, 0, w, h).data;
  const out = document.createElement("canvas");
  out.width = w;
  out.height = h;
  const og = out.getContext("2d");
  const img = og.createImageData(w, h);
  const H = (x, y) => d[(((y + h) % h) * w + ((x + w) % w)) * 4] / 255;
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (H(x - 1, y) - H(x + 1, y)) * strength, dy = (H(x, y - 1) - H(x, y + 1)) * strength;
      const l = Math.hypot(dx, dy, 1), i = (y * w + x) * 4;
      img.data[i] = ((dx / l) * 0.5 + 0.5) * 255;
      img.data[i + 1] = ((dy / l) * 0.5 + 0.5) * 255;
      img.data[i + 2] = ((1 / l) * 0.5 + 0.5) * 255;
      img.data[i + 3] = 255;
    }
  }
  og.putImageData(img, 0, 0);
  const t = new THREE.CanvasTexture(out);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = maxAniso;
  return t;
}

// A soft round blob (smoke, glow, light pools).
export function blobTex(rgb = "255,255,255", alpha = 0.6) {
  return canvasTex(64, 64, (g) => {
    const rg = g.createRadialGradient(32, 32, 2, 32, 32, 30);
    rg.addColorStop(0, `rgba(${rgb},${alpha})`);
    rg.addColorStop(1, `rgba(${rgb},0)`);
    g.fillStyle = rg;
    g.fillRect(0, 0, 64, 64);
  });
}

// Mesh from flat arrays (positions, uvs, indices).
export function meshGeometry(pos, uv, idx) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  if (uv) g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

export const lerp = (a, b, t) => a + (b - a) * t;
export const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
export const damp = (rate, dt) => 1 - Math.exp(-rate * dt);
// Shortest way round from angle b to angle a.
export function angleLerp(b, a, t) {
  let d = a - b;
  while (d > Math.PI) d -= Math.PI * 2;
  while (d < -Math.PI) d += Math.PI * 2;
  return b + d * t;
}
