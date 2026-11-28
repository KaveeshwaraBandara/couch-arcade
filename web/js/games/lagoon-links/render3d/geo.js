// A small helper for building one big mesh out of many pieces (every felt tile of every hole, every
// border beam…): one draw call per material instead of one per piece.
import * as THREE from "three";

const v = new THREE.Vector3();
const n = new THREE.Vector3();
const nm = new THREE.Matrix3();

export class GeoBuilder {
  constructor() {
    this.pos = [];
    this.nrm = [];
    this.uv = [];
    this.idx = [];
  }

  get count() {
    return this.pos.length / 3;
  }

  vert(x, y, z, u, w, nx = 0, ny = 1, nz = 0) {
    this.pos.push(x, y, z);
    this.nrm.push(nx, ny, nz);
    this.uv.push(u, w);
    return this.count - 1;
  }

  tri(a, b, c) {
    this.idx.push(a, b, c);
  }

  // A flat four-cornered face (corners in order round it). Its front is the side (d - a) × (b - a)
  // points to: a floor going a→b east then b→c south faces up. UVs: metres along a→b and a→d,
  // unless uLen / vLen say otherwise.
  face(a, b, c, d, { u0 = 0, v0 = 0, uLen, vLen } = {}) {
    const e1 = new THREE.Vector3(b[0] - a[0], b[1] - a[1], b[2] - a[2]);
    const e2 = new THREE.Vector3(d[0] - a[0], d[1] - a[1], d[2] - a[2]);
    const fn = new THREE.Vector3().crossVectors(e2, e1).normalize();
    const lu = uLen ?? e1.length(), lv = vLen ?? e2.length();
    const i = this.vert(...a, u0, v0, fn.x, fn.y, fn.z);
    this.vert(...b, u0 + lu, v0, fn.x, fn.y, fn.z);
    this.vert(...c, u0 + lu, v0 + lv, fn.x, fn.y, fn.z);
    this.vert(...d, u0, v0 + lv, fn.x, fn.y, fn.z);
    this.idx.push(i, i + 2, i + 1, i, i + 3, i + 2);
  }

  // Appends a three.js geometry, moved by `matrix`.
  add(geo, matrix) {
    const p = geo.attributes.position, nr = geo.attributes.normal, uv = geo.attributes.uv;
    const base = this.count;
    nm.getNormalMatrix(matrix);
    for (let i = 0; i < p.count; i++) {
      v.fromBufferAttribute(p, i).applyMatrix4(matrix);
      if (nr) n.fromBufferAttribute(nr, i).applyMatrix3(nm).normalize();
      else n.set(0, 1, 0);
      this.vert(v.x, v.y, v.z, uv ? uv.getX(i) : 0, uv ? uv.getY(i) : 0, n.x, n.y, n.z);
    }
    if (geo.index) for (let i = 0; i < geo.index.count; i++) this.idx.push(base + geo.index.getX(i));
    else for (let i = 0; i < p.count; i++) this.idx.push(base + i);
  }

  build() {
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    g.setAttribute("normal", new THREE.Float32BufferAttribute(this.nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    g.setIndex(this.count > 65535 ? new THREE.Uint32BufferAttribute(this.idx, 1) : this.idx);
    g.computeBoundingSphere();
    return g;
  }
}
