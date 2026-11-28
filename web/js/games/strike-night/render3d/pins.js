// The pins: our lane's ten (placed from the game every frame) and the neighbouring lanes' racks
// (standing still). The shape is the same regulation outline the physics uses (PIN_PROFILE).
import * as THREE from "three";
import { M, PITCH, LANES, toWorld, toQuat } from "./units.js";
import { PIN_PROFILE, PIN_HEIGHT } from "../constants.js";
import { PIN_SPOTS } from "../sim/rack.js";
import { pinSkin } from "./textures.js";

// A smooth lathe through the outline's points.
export function pinGeometry(segments = 40) {
  const pts = PIN_PROFILE.map(([h, r]) => new THREE.Vector2(r * M, h * M));
  const curve = new THREE.SplineCurve(pts);
  const smooth = curve.getSpacedPoints(64);
  smooth[0].x = PIN_PROFILE[0][1] * M; // keep the flat foot and the tip exactly where they are
  smooth[0].y = 0;
  smooth[smooth.length - 1].set(0, PIN_HEIGHT * M);
  const g = new THREE.LatheGeometry(smooth, segments);
  // Map the picture by height (not by point number), so the neck stripes are exactly on the neck.
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) uv.setY(i, pos.getY(i) / (PIN_HEIGHT * M));
  // Close the base with a flat disc.
  const base = new THREE.CircleGeometry(PIN_PROFILE[0][1] * M, segments);
  base.rotateX(Math.PI / 2);
  const merged = mergeTwo(g, base);
  merged.computeBoundingSphere();
  return merged;
}

function mergeTwo(a, b) {
  const out = new THREE.BufferGeometry();
  const ia = a.index ? a.index.array : [...Array(a.attributes.position.count).keys()];
  const ib = b.index ? b.index.array : [...Array(b.attributes.position.count).keys()];
  const n = a.attributes.position.count;
  for (const name of ["position", "normal", "uv"]) {
    const A = a.attributes[name].array, B = b.attributes[name].array;
    const arr = new Float32Array(A.length + B.length);
    arr.set(A);
    arr.set(B, A.length);
    out.setAttribute(name, new THREE.BufferAttribute(arr, a.attributes[name].itemSize));
  }
  out.setIndex([...ia, ...Array.from(ib, (i) => i + n)]);
  return out;
}

export function pinMaterial() {
  return new THREE.MeshPhysicalMaterial({
    map: pinSkin(PIN_HEIGHT), roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.08, envMapIntensity: 0.8,
  });
}

export class PinSet {
  constructor(scene) {
    this.geo = pinGeometry();
    this.mat = pinMaterial();
    this.meshes = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(this.geo, this.mat);
      m.castShadow = m.receiveShadow = true;
      scene.add(m);
      return m;
    });
    // The other lanes' pins: one instanced mesh, all standing.
    const others = LANES.filter((l) => l !== 0);
    this.neighbours = new THREE.InstancedMesh(this.geo, this.mat, others.length * 10);
    this.neighbours.castShadow = true;
    const mtx = new THREE.Matrix4();
    let k = 0;
    for (const lane of others) for (const [x, z] of PIN_SPOTS) this.neighbours.setMatrixAt(k++, mtx.makeTranslation(lane * PITCH + x * M, 0, -z * M));
    scene.add(this.neighbours);
  }

  // Puts each pin where the game says. `lift` (m, per pin, from the pinsetter animation) raises
  // pins off the deck; `hidden` hides pins the machine is still carrying.
  update(pins, { lift = null, hidden = null } = {}) {
    pins.forEach((p, i) => {
      const m = this.meshes[i];
      m.visible = p.state !== "gone" && !(hidden && hidden[i]);
      if (!m.visible) return;
      toWorld(p.x, p.y, p.z, m.position);
      if (lift) m.position.y += lift[i] ?? 0;
      toQuat(p.q, m.quaternion);
    });
  }

  dispose() {
    this.geo.dispose();
    this.mat.map?.dispose();
    this.mat.dispose();
  }
}
