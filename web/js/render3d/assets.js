// The heavier 3D files: the car model, the two sky photos and the water ripples. They load in the
// background once and are shared by every 3D view on the page; the race never waits for them
// (cars and sky built in code stand in until they arrive).
import * as THREE from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";
import { RGBELoader } from "three/addons/loaders/RGBELoader.js";

// Relative to the page, so it works on GitHub Pages under /couch-arcade/ and on localhost.
const BASE = "assets/3d/";
const cache = new Map();

function once(key, load) {
  if (!cache.has(key)) cache.set(key, load().catch((err) => { cache.delete(key); throw err; }));
  return cache.get(key);
}

// The concept car (glTF). Resolves to its scene; clone it for each car.
export const loadCarModel = () => once("car", () => new GLTFLoader().loadAsync(`${BASE}concept-car.glb`).then((g) => {
  // The plate and the steering wheel badge show a logo: hide them. The wipers (a sixth of the
  // whole car's vertices), pedals, engine and axles can't be seen from a racing camera, so
  // they're dropped to keep eight cars quick to draw. Only parts with nothing attached to them
  // go: the whole body hangs off "BodyUnderside", for example.
  const hide = /^License.?Plate$|SteeringEmblem|WindshieldWipers|InteriorPedal|^Engine$|^Axles$/;
  const drop = [];
  g.scene.traverse((o) => { if ((hide.test(o.name) || o.material?.name === "License") && o.children.length === 0) drop.push(o); });
  for (const o of drop) o.removeFromParent();
  return g.scene;
}));

// A sky photo (HDR), for realistic light and reflections. "sunset" or "night".
export const loadSky = (name) => once(`sky-${name}`, () => new RGBELoader().loadAsync(`${BASE}sky-${name}.hdr`).then((t) => {
  t.mapping = THREE.EquirectangularReflectionMapping;
  return t;
}));

export const loadWaterNormals = () => once("water", () => new THREE.TextureLoader().loadAsync(`${BASE}water-normals.jpg`).then((t) => {
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}));
