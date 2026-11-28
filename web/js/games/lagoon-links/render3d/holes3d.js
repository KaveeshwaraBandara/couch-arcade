// The nine holes in 3D, built from the same plans the ball rolls on (sim/course.js), so every
// border, ramp and hill is exactly where the physics has it: carpet felt (with the bump of each
// hill), sand traps and deck planks, teak borders on posts, stone walls under the raised greens and
// round the pools, a real hole for the cup with its plastic liner, a pin with a waving flag, the tee
// mat, and a painted sign at each tee. Everything that never moves is merged into one mesh per
// material for all nine holes; only the flags move.
import * as THREE from "three";
import { textures, flagTexture, signTexture } from "./textures.js";
import { waterMaterial } from "./water.js";
import { GeoBuilder } from "./geo.js";
import { holeOffset, holes, GROUND_Y, POOL_Y } from "./layout.js";
import { surface, groundAt, WALL_T } from "../sim/course.js";
import { CUP_RADIUS, WALL_H } from "../constants.js";
import { HOLES } from "../holes.js";

const S = { h: 0, gx: 0, gz: 0 };
const CORNERS = { nw: [0, 0], ne: [1, 0], se: [1, 1], sw: [0, 1] };
const KEEP = { full: ["nw", "ne", "se", "sw"], sw: ["nw", "se", "sw"], se: ["ne", "se", "sw"], nw: ["nw", "ne", "sw"], ne: ["nw", "ne", "se"] };
const SIDE_CORNERS = { n: ["nw", "ne"], e: ["ne", "se"], s: ["se", "sw"], w: ["sw", "nw"] };
const STEP = { n: [0, -1], s: [0, 1], w: [-1, 0], e: [1, 0] };
const RAIL_GAP = 0.035; // the rail starts a little below the felt, so there's never a crack
const POST_W = WALL_T + 0.022;
const PIN_H = 1.05;
const FLAG_W = 0.46, FLAG_H = 0.3;

export class HoleViews {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    const t = textures();
    const b = {
      felt: new GeoBuilder(), sand: new GeoBuilder(), planks: new GeoBuilder(), rail: new GeoBuilder(),
      railTop: new GeoBuilder(), post: new GeoBuilder(), stone: new GeoBuilder(), pool: new GeoBuilder(),
      white: new GeoBuilder(), dark: new GeoBuilder(), mat: new GeoBuilder(), ao: new GeoBuilder(),
    };
    this.list = holes();
    this.flags = [];
    this.list.forEach((hole, n) => {
      const o = holeOffset(n);
      for (const tile of hole.tiles) {
        if (tile.kind === "floor") this.tileTop(b, hole, tile, o);
        if (tile.kind === "floor" || tile.kind === "water") this.tileEdges(b, hole, tile, o);
      }
      for (const w of hole.walls) {
        this.wall(b, w, o);
        this.contact(b.ao, hole, w, o);
      }
      this.posts(b, hole, o);
      this.cup(b, hole, o);
      this.tee(b, hole, o);
      this.flags.push(this.flag(hole, n, o));
      this.sign(b, hole, n, o);
    });

    const mat = (opts) => new THREE.MeshStandardMaterial(opts);
    const tint = (tex, hex) => mat({ map: tex, color: hex, roughness: 0.6 });
    const add = (builder, material, { cast = false, receive = true } = {}) => {
      if (!builder.count) return null;
      const m = new THREE.Mesh(builder.build(), material);
      m.castShadow = cast;
      m.receiveShadow = receive;
      this.group.add(m);
      return m;
    };
    add(b.felt, mat({ map: t.felt, normalMap: t.feltNormal, normalScale: new THREE.Vector2(0.6, 0.6), roughness: 0.93 }));
    add(b.sand, mat({ map: t.sand, normalMap: t.sandNormal, roughness: 1 }));
    add(b.planks, mat({ map: t.planks, roughness: 0.8 }), { cast: true });
    add(b.rail, mat({ map: t.teak, roughness: 0.55 }), { cast: true });
    add(b.railTop, mat({ map: t.teakTop, roughness: 0.5 }), { cast: true });
    add(b.post, tint(t.teak, 0x8f6446), { cast: true });
    add(b.stone, mat({ map: t.stone, normalMap: t.stoneNormal, roughness: 0.9 }), { cast: true });
    add(b.white, mat({ color: 0xf2f1ec, roughness: 0.35, side: THREE.DoubleSide }));
    add(b.dark, mat({ color: 0x1b1d1a, roughness: 0.9 }));
    add(b.mat, mat({ color: 0x23552d, roughness: 0.96 }));
    // Soft shade along the foot of every border, on the felt and the lawn (light doesn't reach
    // right into the corner), so the borders sit on the course instead of floating over it.
    const ao = add(b.ao, new THREE.MeshBasicMaterial({ map: aoTexture(), transparent: true, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 }), { receive: false });
    if (ao) ao.renderOrder = 1;
    this.poolMat = waterMaterial({ scale: 1.6 });
    add(b.pool, this.poolMat, { receive: false });
    this.time = 0;
  }

  // ---------- The playing surface ----------
  // One tile's felt (or sand, or planks), following the sim's heights exactly. Hills get a finer
  // grid so their bump is smooth; the cup's tile is a square with a round hole in it.
  tileTop(b, hole, t, o) {
    const out = t.surface === "sand" ? b.sand : t.surface === "wood" ? b.planks : b.felt;
    const at = (u, v) => {
      const x = t.x0 + u, z = t.z0 + v;
      surface(hole, Math.min(t.x0 + 0.9999, x), Math.min(t.z0 + 0.9999, z), S);
      const n = new THREE.Vector3(-S.gx, 1, -S.gz).normalize();
      return out.vert(x + o.x, S.h, z + o.z, x + o.x, z + o.z, n.x, n.y, n.z);
    };
    const isCup = Math.abs(t.x0 + 0.5 - hole.cup.x) < 1e-6 && Math.abs(t.z0 + 0.5 - hole.cup.z) < 1e-6;
    if (isCup) {
      // Rays out from the cup: each hits the circle of the cup and the edge of the square.
      const K = 32, base = out.count;
      for (let i = 0; i < K; i++) {
        const a = (i / K) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
        const edge = 0.5 / Math.max(Math.abs(c), Math.abs(s));
        at(0.5 + c * CUP_RADIUS, 0.5 + s * CUP_RADIUS);
        at(0.5 + c * edge, 0.5 + s * edge);
      }
      for (let i = 0; i < K; i++) {
        const j = (i + 1) % K;
        const a = base + i * 2, bb = base + j * 2;
        out.tri(a, bb, a + 1);
        out.tri(a + 1, bb, bb + 1);
      }
      return;
    }
    if (t.shape !== "full") {
      const [p, q, r] = KEEP[t.shape].map((k) => at(...CORNERS[k]));
      upTri(out, p, q, r);
      return;
    }
    const N = t.hill ? 8 : 1;
    const base = out.count;
    for (let j = 0; j <= N; j++) for (let i = 0; i <= N; i++) at(i / N, j / N);
    for (let j = 0; j < N; j++) {
      for (let i = 0; i < N; i++) {
        const a = base + j * (N + 1) + i;
        upTri(out, a, a + 1, a + N + 2);
        upTri(out, a, a + N + 2, a + N + 1);
      }
    }
  }

  // Where felt meets a pool: a stone edge down into the water. Where a pool meets the lawn: a low
  // stone curb. The pool's water itself.
  tileEdges(b, hole, t, o) {
    if (t.kind === "water") {
      const x = t.x0 + o.x, z = t.z0 + o.z;
      b.pool.face([x, POOL_Y, z], [x + 1, POOL_Y, z], [x + 1, POOL_Y, z + 1], [x, POOL_Y, z + 1]);
    }
    for (const side of ["n", "e", "s", "w"]) {
      const [dc, dr] = STEP[side];
      const c = t.c + dc, r = t.r + dr;
      const n = c < 0 || r < 0 || c >= hole.W || r >= hole.H ? null : hole.tiles[r * hole.W + c];
      const [ka, kb] = SIDE_CORNERS[side];
      const [ua, va] = CORNERS[ka], [ub, vb] = CORNERS[kb];
      const ax = t.x0 + ua + o.x, az = t.z0 + va + o.z, bx = t.x0 + ub + o.x, bz = t.z0 + vb + o.z;
      if (t.kind === "floor" && n?.kind === "water" && t.shape === "full") {
        const out = t.surface === "wood" ? b.rail : b.stone;
        const ha = t.corners[ka], hb = t.corners[kb], low = POOL_Y - 0.2;
        out.face([bx, hb, bz], [ax, ha, az], [ax, low, az], [bx, low, bz], { vLen: (ha - low) * 2 });
      }
      if (t.kind === "water" && (!n || n.kind === "void")) {
        // A curb 10 cm thick, its middle on the edge.
        const nx = dc * 0.05, nz = dr * 0.05;
        const top = POOL_Y + 0.05, low = GROUND_Y - 0.06;
        b.stone.face([ax + nx, top, az + nz], [bx + nx, top, bz + nz], [bx - nx, top, bz - nz], [ax - nx, top, az - nz], { vLen: 0.1 });
        b.stone.face([ax + nx, top, az + nz], [ax + nx, low, az + nz], [bx + nx, low, bz + nz], [bx + nx, top, bz + nz]);
      }
    }
  }

  // ---------- Borders ----------
  // A beam of teak along the border, from the ground (or the lower green) to WALL_H above the felt.
  // Under a raised green the part below the felt is a stone wall instead.
  wall(b, w, o) {
    const ax = w.ax + o.x, az = w.az + o.z, bx = w.bx + o.x, bz = w.bz + o.z;
    const len = Math.hypot(bx - ax, bz - az);
    const base = (v) => (v < -0.5 ? GROUND_Y - 0.08 : v);
    const baseA = base(w.baseA), baseB = base(w.baseB);
    const railA = w.topA - WALL_H - RAIL_GAP, railB = w.topB - WALL_H - RAIL_GAP;
    // Raised: the felt is well above the lawn (or the lower green), so there's a wall to hold it up.
    const raised = Math.max(railA - Math.max(baseA, GROUND_Y), railB - Math.max(baseB, GROUND_Y)) > 0.12;
    if (raised) {
      box(b.stone, null, ax, az, bx, bz, WALL_T + 0.06, baseA, baseB, railA + 0.01, railB + 0.01, len, 2);
      box(b.rail, b.railTop, ax, az, bx, bz, WALL_T, railA, railB, w.topA, w.topB, len, 0.5);
    } else {
      box(b.rail, b.railTop, ax, az, bx, bz, WALL_T, baseA, baseB, w.topA, w.topB, len, 0.5);
    }
  }

  // A strip of shade 15 cm wide on each side of a border, on whatever the side is (felt, lawn).
  contact(out, hole, w, o) {
    const len = Math.hypot(w.bx - w.ax, w.bz - w.az);
    const dx = (w.bx - w.ax) / len, dz = (w.bz - w.az) / len;
    for (const side of [-1, 1]) {
      const nx = -dz * side, nz = dx * side;
      const near = WALL_T / 2, far = near + 0.15;
      const mid = groundAt(hole, (w.ax + w.bx) / 2 + nx * 0.2, (w.az + w.bz) / 2 + nz * 0.2).kind;
      if (mid === "water") continue;
      const lift = 0.003;
      const h = (x, z) => (mid === "floor" ? surface(hole, x, z, S).h : GROUND_Y) + lift;
      // Inset the ends a little so a strip doesn't poke past a corner.
      const ax = w.ax + dx * 0.02, az = w.az + dz * 0.02, bx = w.bx - dx * 0.02, bz = w.bz - dz * 0.02;
      const ha = h(ax + nx * 0.05, az + nz * 0.05), hb = h(bx + nx * 0.05, bz + nz * 0.05);
      const p = (x, z, d, y) => [x + nx * d + o.x, y, z + nz * d + o.z];
      const i = out.vert(...p(ax, az, near, ha), 0, 0);
      out.vert(...p(bx, bz, near, hb), 1, 0);
      out.vert(...p(bx, bz, far, hb), 1, 1);
      out.vert(...p(ax, az, far, ha), 0, 1);
      out.tri(i, i + 1, i + 2);
      out.tri(i, i + 2, i + 3);
    }
  }

  // A post at every corner and end of the borders, and every couple of metres along long runs.
  posts(b, hole, o) {
    const spots = new Map();
    const put = (x, z, top, low) => {
      const key = `${Math.round(x * 100)},${Math.round(z * 100)}`;
      const s = spots.get(key);
      if (s) { s.top = Math.max(s.top, top); s.low = Math.min(s.low, low); } else spots.set(key, { x, z, top, low });
    };
    for (const w of hole.walls) {
      const low = Math.min(w.baseA, w.baseB) < -0.5 ? GROUND_Y - 0.08 : Math.min(w.baseA, w.baseB);
      put(w.ax, w.az, w.topA, low);
      put(w.bx, w.bz, w.topB, low);
      const len = Math.hypot(w.bx - w.ax, w.bz - w.az);
      const n = Math.floor(len / 2.4);
      for (let i = 1; i <= n; i++) {
        const k = i / (n + 1);
        put(w.ax + (w.bx - w.ax) * k, w.az + (w.bz - w.az) * k, w.topA + (w.topB - w.topA) * k, low);
      }
    }
    for (const s of spots.values()) {
      const x = s.x + o.x, z = s.z + o.z, h = POST_W / 2, top = s.top + 0.035;
      const c = [[x - h, z - h], [x + h, z - h], [x + h, z + h], [x - h, z + h]];
      for (let i = 0; i < 4; i++) {
        const [p, q] = [c[i], c[(i + 1) % 4]];
        b.post.face([q[0], top, q[1]], [p[0], top, p[1]], [p[0], s.low, p[1]], [q[0], s.low, q[1]], { uLen: POST_W / 2, vLen: (top - s.low) * 4 });
      }
      // A little pyramid cap.
      const tip = b.post.vert(x, top + 0.035, z, 0.5, 0.5);
      for (let i = 0; i < 4; i++) {
        const p = c[i], q = c[(i + 1) % 4];
        const nx = (p[0] + q[0]) / 2 - x, nz = (p[1] + q[1]) / 2 - z, l = Math.hypot(nx, nz, 0.035);
        const i1 = b.post.vert(p[0], top, p[1], 0, 0, nx / l, 0.5, nz / l);
        const i2 = b.post.vert(q[0], top, q[1], 1, 0, nx / l, 0.5, nz / l);
        b.post.tri(tip, i2, i1);
      }
    }
  }

  // ---------- The cup, the tee and the sign ----------
  cup(b, hole, o) {
    const x = hole.cup.x + o.x, z = hole.cup.z + o.z, y = hole.cupY;
    const liner = new THREE.CylinderGeometry(CUP_RADIUS, CUP_RADIUS, 0.22, 28, 1, true);
    b.white.add(liner, new THREE.Matrix4().makeTranslation(x, y - 0.11, z));
    const rim = new THREE.RingGeometry(CUP_RADIUS - 0.004, CUP_RADIUS + 0.016, 32).rotateX(-Math.PI / 2);
    b.white.add(rim, new THREE.Matrix4().makeTranslation(x, y + 0.002, z));
    const bottom = new THREE.CircleGeometry(CUP_RADIUS, 28).rotateX(-Math.PI / 2);
    b.dark.add(bottom, new THREE.Matrix4().makeTranslation(x, y - 0.22, z));
    const pin = new THREE.CylinderGeometry(0.016, 0.016, PIN_H + 0.22, 8);
    b.white.add(pin, new THREE.Matrix4().makeTranslation(x, y + PIN_H / 2 - 0.11, z));
  }

  tee(b, hole, o) {
    const x = hole.tee.x + o.x, z = hole.tee.z + o.z;
    surface(hole, hole.tee.x, hole.tee.z, S);
    const y = S.h + 0.004;
    b.mat.face([x - 0.55, y, z - 0.24], [x + 0.55, y, z - 0.24], [x + 0.55, y, z + 0.24], [x - 0.55, y, z + 0.24]);
    const dot = new THREE.CircleGeometry(0.045, 16).rotateX(-Math.PI / 2);
    b.white.add(dot, new THREE.Matrix4().makeTranslation(x, y + 0.002, z));
  }

  // A flag on the pin, its cloth waving (moved in update()).
  flag(hole, n, o) {
    const geo = new THREE.PlaneGeometry(FLAG_W, FLAG_H, 10, 4);
    geo.translate(FLAG_W / 2, -FLAG_H / 2, 0);
    const m = new THREE.Mesh(geo, new THREE.MeshStandardMaterial({ map: flagTexture(n + 1), side: THREE.DoubleSide, roughness: 0.8 }));
    m.position.set(hole.cup.x + o.x + 0.012, hole.cupY + PIN_H, hole.cup.z + o.z);
    m.rotation.y = 0.5; // streaming away to the north-east, as the breeze goes
    m.castShadow = true;
    m.userData.rest = Float32Array.from(geo.attributes.position.array);
    this.group.add(m);
    return m;
  }

  // The driftwood sign behind the tee: the hole's number, par and name, facing the players.
  sign(b, hole, n, o) {
    const x = hole.tee.x + o.x, z = hole.H / 2 + o.z + 0.62;
    const board = new THREE.Mesh(new THREE.PlaneGeometry(1.1, 0.55), new THREE.MeshStandardMaterial({ map: signTexture(n + 1, hole.par, HOLES[n].name), roughness: 0.8 }));
    board.position.set(x, 0.42, z);
    board.rotation.x = -0.32;
    board.castShadow = true;
    this.group.add(board);
    const back = new THREE.BoxGeometry(1.1, 0.55, 0.04);
    b.post.add(back, new THREE.Matrix4().compose(new THREE.Vector3(x, 0.42, z - 0.025), new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(1, 0, 0), -0.32), new THREE.Vector3(1, 1, 1)));
    for (const s of [-0.42, 0.42]) b.post.add(new THREE.BoxGeometry(0.06, 0.56, 0.06), new THREE.Matrix4().makeTranslation(x + s, 0.16, z - 0.06));
  }

  update(dt) {
    this.time += dt;
    this.poolMat.uniforms.time.value = this.time;
    // The flags ripple: a wave running out from the pin, bigger at the free end.
    for (const [k, m] of this.flags.entries()) {
      const p = m.geometry.attributes.position, rest = m.userData.rest;
      for (let i = 0; i < p.count; i++) {
        const x = rest[i * 3], y = rest[i * 3 + 1];
        const reach = x / FLAG_W;
        p.setZ(i, Math.sin(this.time * 5.2 - x * 11 + k) * 0.035 * reach + Math.sin(this.time * 3.1 - x * 5 + y * 4) * 0.015 * reach);
      }
      p.needsUpdate = true;
      m.geometry.computeVertexNormals();
    }
  }
}

// Dark at the border, fading out over the strip.
function aoTexture() {
  const c = document.createElement("canvas");
  c.width = 4;
  c.height = 64;
  const g = c.getContext("2d");
  const grad = g.createLinearGradient(0, 0, 0, 64);
  grad.addColorStop(0, "rgba(0,0,0,0.42)");
  grad.addColorStop(0.35, "rgba(0,0,0,0.18)");
  grad.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = grad;
  g.fillRect(0, 0, 4, 64);
  const t = new THREE.CanvasTexture(c);
  t.flipY = false;
  return t;
}

// A triangle facing up, whichever order its corners come in.
function upTri(b, i, j, k) {
  const p = b.pos;
  const ax = p[j * 3] - p[i * 3], az = p[j * 3 + 2] - p[i * 3 + 2];
  const bx = p[k * 3] - p[i * 3], bz = p[k * 3 + 2] - p[i * 3 + 2];
  if (az * bx - ax * bz > 0) b.tri(i, j, k);
  else b.tri(i, k, j);
}

// A beam from (ax, az) to (bx, bz), `thick` wide, from the bottom heights to the top heights at each
// end: both long sides, both ends and the top (in `top`, or the same builder). `uPer` metres of beam
// per texture repeat.
function box(sides, top, ax, az, bx, bz, thick, lowA, lowB, highA, highB, len, uPer) {
  const dx = (bx - ax) / len, dz = (bz - az) / len;
  const nx = -dz * (thick / 2), nz = dx * (thick / 2);
  const A1 = [ax + nx, az + nz], A2 = [ax - nx, az - nz], B1 = [bx + nx, bz + nz], B2 = [bx - nx, bz - nz];
  const u = len / uPer;
  const vh = Math.max(highA - lowA, highB - lowB) * 4;
  sides.face([A1[0], highA, A1[1]], [B1[0], highB, B1[1]], [B1[0], lowB, B1[1]], [A1[0], lowA, A1[1]], { uLen: u, vLen: vh });
  sides.face([B2[0], highB, B2[1]], [A2[0], highA, A2[1]], [A2[0], lowA, A2[1]], [B2[0], lowB, B2[1]], { uLen: u, vLen: vh });
  sides.face([A2[0], highA, A2[1]], [A1[0], highA, A1[1]], [A1[0], lowA, A1[1]], [A2[0], lowA, A2[1]], { uLen: 0.04, vLen: vh });
  sides.face([B1[0], highB, B1[1]], [B2[0], highB, B2[1]], [B2[0], lowB, B2[1]], [B1[0], lowB, B1[1]], { uLen: 0.04, vLen: vh });
  (top ?? sides).face([A2[0], highA, A2[1]], [B2[0], highB, B2[1]], [B1[0], highB, B1[1]], [A1[0], highA, A1[1]], { uLen: u, vLen: 1 });
}
