// The golf balls: one per player, in their colour with their number printed on it, rolling (they
// turn as they go), dropping into the cup, sinking in a pool, vanishing into a pipe. While a ball
// waits for its putt it shows a dashed aim line in the player's colour and a tag with the player's
// number and name; a rolling ball leaves a faint trail so a fast putt is easy to follow.
//
// Everyone putts from the same tee, so the sim's balls all sit on one spot to start with. Here,
// balls resting on the same spot are spread into a little rack (drawing only) so each can be seen;
// once putted, a ball glides onto its true line within a fraction of a second.
import * as THREE from "three";
import { canvasTex, damp } from "../../../render3d/util.js";
import { COLORS, playerNumber } from "../../../sim/constants.js";
import { textures, dashTexture } from "./textures.js";
import { POOL_Y } from "./layout.js";
import { surface } from "../sim/course.js";
import { canPutt } from "../sim/game.js";
import { BALL_RADIUS, DROP_TIME, MAX_STROKES } from "../constants.js";

const R = BALL_RADIUS;
const AIM_LEN = 1.5;
const AIM_SEGS = 16;
const TRAIL = 28; // points in a trail
const TRAIL_EVERY = 1 / 40; // seconds between them
const RACK = 0.3; // metres between balls in the rack at the tee
const S = { h: 0, gx: 0, gz: 0 };
const ballGeo = new THREE.SphereGeometry(R, 32, 20);
const blobTex = canvasTex(64, 64, (g) => {
  const rg = g.createRadialGradient(32, 32, 2, 32, 32, 31);
  rg.addColorStop(0, "rgba(0,0,0,0.55)");
  rg.addColorStop(1, "rgba(0,0,0,0)");
  g.fillStyle = rg;
  g.fillRect(0, 0, 64, 64);
});
const prints = new Map();

// The ball's cover: the player's colour with their number printed twice round it.
function printTexture(colorIndex) {
  if (prints.has(colorIndex)) return prints.get(colorIndex);
  const col = COLORS[colorIndex % COLORS.length];
  const tex = canvasTex(256, 128, (g, w, h) => {
    g.fillStyle = col;
    g.fillRect(0, 0, w, h);
    g.font = "900 46px 'Bricolage Grotesque', system-ui, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    const dark = colorIndex % COLORS.length === 2 || colorIndex % COLORS.length === 7;
    g.fillStyle = dark ? "#1a1a2a" : "#ffffff";
    for (const x of [w * 0.25, w * 0.75]) g.fillText(String(playerNumber(colorIndex)), x, h / 2 + 2);
  });
  prints.set(colorIndex, tex);
  return tex;
}

// The tag over a ball: the number in a disc of the player's colour, and (when there's room) the name.
function tagTexture(name, color, number, withName) {
  const label = name.length > 12 ? `${name.slice(0, 11)}…` : name;
  return canvasTex(withName ? 320 : 96, 96, (g, w) => {
    g.font = "800 44px 'Bricolage Grotesque', system-ui, sans-serif";
    let x0 = (w - 68) / 2, pw = 68;
    if (withName) {
      const tw = Math.min(w - 110, g.measureText(label).width);
      pw = tw + 104;
      x0 = (w - pw) / 2;
    }
    g.fillStyle = "rgba(10,20,30,0.7)";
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
    if (withName) {
      g.fillStyle = "#fff";
      g.textAlign = "left";
      g.fillText(label, x0 + 70, 50, pw - 90);
    }
  });
}

class BallModel {
  constructor(parent, dash) {
    this.mat = new THREE.MeshPhysicalMaterial({
      color: 0xffffff, roughness: 0.32, clearcoat: 1, clearcoatRoughness: 0.12,
      normalMap: textures().dimples, normalScale: new THREE.Vector2(0.45, 0.45),
    });
    this.mesh = new THREE.Mesh(ballGeo, this.mat);
    this.mesh.castShadow = true;
    this.blob = new THREE.Mesh(new THREE.PlaneGeometry(R * 3.2, R * 3.2).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ map: blobTex, transparent: true, depthWrite: false, opacity: 0.6 }));
    this.blob.renderOrder = 2;
    this.tag = new THREE.Sprite(new THREE.SpriteMaterial({ depthTest: false, depthWrite: false, transparent: true, sizeAttenuation: false }));
    this.tag.renderOrder = 20;
    this.tag.center.set(0.5, -0.35);
    this.tagKey = "";

    // The aim line: a strip of dashes lying on the felt.
    const aimGeo = new THREE.BufferGeometry();
    aimGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array((AIM_SEGS + 1) * 2 * 3), 3));
    const uv = [];
    const idx = [];
    for (let i = 0; i <= AIM_SEGS; i++) {
      const u = (i / AIM_SEGS) * AIM_LEN * 5;
      uv.push(u, 0, u, 1);
      if (i < AIM_SEGS) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    aimGeo.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
    aimGeo.setIndex(idx);
    this.aimMat = new THREE.MeshBasicMaterial({ map: dash, transparent: true, depthWrite: false, side: THREE.DoubleSide, opacity: 0.95 });
    this.aim = new THREE.Mesh(aimGeo, this.aimMat);
    this.aim.frustumCulled = false;
    this.aim.renderOrder = 3;

    // The trail behind a rolling ball.
    const trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute("position", new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3));
    trailGeo.setAttribute("color", new THREE.BufferAttribute(new Float32Array(TRAIL * 2 * 3), 3));
    const tidx = [];
    for (let i = 0; i < TRAIL - 1; i++) tidx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    trailGeo.setIndex(tidx);
    this.trail = new THREE.Mesh(trailGeo, new THREE.MeshBasicMaterial({ vertexColors: true, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, toneMapped: false }));
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 2;
    this.points = []; // recent { x, y, z } while rolling
    this.sinceTrail = 0;

    parent.add(this.mesh, this.blob, this.tag, this.aim, this.trail);
    this.color = new THREE.Color();
    this.colorIndex = -1;
    this.shown = new THREE.Vector3(); // where it's drawn, before the rack offset
    this.rack = new THREE.Vector2(); // the rack offset now
    this.state = "";
    this.stateTime = 0;
    this.pop = 1; // grows back in after coming back from the water
    this.from = null; // where a holed ball started its drop
    this.fresh = true;
  }

  setColor(i) {
    if (i === this.colorIndex) return;
    this.colorIndex = i;
    this.color.set(COLORS[i % COLORS.length]);
    this.mat.map = printTexture(i);
    this.mat.needsUpdate = true;
    this.aimMat.color.copy(this.color).multiplyScalar(1.15);
  }

  setTag(name, number, withName) {
    const key = `${name}|${number}|${this.colorIndex}|${withName}`;
    if (key === this.tagKey) return;
    this.tagKey = key;
    this.tag.material.map?.dispose();
    this.tag.material.map = tagTexture(name, COLORS[this.colorIndex % COLORS.length], number, withName);
    this.tag.material.needsUpdate = true;
    const h = 0.036;
    this.tag.scale.set(h * ((withName ? 320 : 96) / 96), h, 1);
  }

  dispose() {
    for (const o of [this.mesh, this.blob, this.tag, this.aim, this.trail]) o.removeFromParent();
    this.tag.material.map?.dispose();
    for (const o of [this.blob, this.aim, this.trail]) o.geometry.dispose();
    this.mat.dispose();
  }
}

export class BallViews {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.models = new Map();
    this.dash = dashTexture();
    this.time = 0;
    this.q = new THREE.Quaternion();
    this.axis = new THREE.Vector3();
  }

  get(pid) {
    return this.models.get(pid);
  }

  // Where a ball is drawn now (world), or null.
  where(pid) {
    const m = this.models.get(pid);
    return m?.mesh.visible ? m.mesh.position : null;
  }

  // n: the course's hole number being played, o: its offset, hole: the built hole.
  update(game, dt, hole, o) {
    this.time += dt;
    this.dash.offset.x = -this.time * 1.6;
    const live = game.phase === "intro" || game.phase === "play" || game.phase === "scorecard";
    const seen = new Set();
    if (live && hole) {
      const racks = this.racks(game);
      for (const pid of game.order) {
        const p = game.players.get(pid);
        if (!p?.ball) continue;
        seen.add(pid);
        let m = this.models.get(pid);
        if (!m) { m = new BallModel(this.group, this.dash); this.models.set(pid, m); }
        this.place(m, p, game, hole, o, racks.get(pid), dt);
      }
    }
    for (const [pid, m] of this.models) {
      if (!seen.has(pid)) { m.dispose(); this.models.delete(pid); }
    }
  }

  // Balls resting together get a place in a little rack round the spot (4 to a row).
  racks(game) {
    const out = new Map();
    const resting = game.order.map((pid) => game.players.get(pid)).filter((p) => p?.ball && !p.done && p.ball.state === "rest");
    const used = new Set();
    for (const p of resting) {
      if (used.has(p.pid)) continue;
      const group = resting.filter((q) => !used.has(q.pid) && Math.hypot(q.ball.x - p.ball.x, q.ball.z - p.ball.z) < 0.06);
      group.forEach((q) => used.add(q.pid));
      if (group.length < 2) continue;
      const cols = Math.min(4, group.length), rows = Math.ceil(group.length / cols);
      group.forEach((q, i) => {
        const c = i % cols, r = Math.floor(i / cols);
        const inRow = Math.min(cols, group.length - r * cols);
        out.set(q.pid, { x: (c - (inRow - 1) / 2) * RACK, z: (r - (rows - 1) / 2) * RACK, crowd: true });
      });
    }
    return out;
  }

  place(m, p, game, hole, o, rack, dt) {
    const b = p.ball;
    m.setColor(p.color ?? 0);
    if (b.state !== m.state) {
      if (m.state === "water" && b.state === "rest") m.pop = 0;
      if (b.state === "cup") m.from = { x: m.shown.x, z: m.shown.z };
      if (b.state === "roll" && m.state !== "roll") m.points.length = 0;
      m.state = b.state;
      m.stateTime = 0;
    }
    m.stateTime += dt;
    m.pop = Math.min(1, m.pop + dt * 4);

    // The rack offset eases in and out.
    const want = rack ?? { x: 0, z: 0 };
    const k = m.fresh ? 1 : damp(b.state === "rest" ? 7 : 10, dt);
    m.rack.x += (want.x - m.rack.x) * k;
    m.rack.y += (want.z - m.rack.y) * k;
    let x = b.x + m.rack.x, z = b.z + m.rack.y;
    surface(hole, x, z, S);
    let y = S.h + R;
    let visible = true, sink = 0;
    if (b.state === "cup") {
      // Drops in: slides to the middle and falls to the bottom of the cup.
      const t = Math.min(1, m.stateTime / DROP_TIME);
      const f = m.from ?? { x: b.x, z: b.z };
      x = f.x + (hole.cup.x - f.x) * Math.min(1, t * 1.6);
      z = f.z + (hole.cup.z - f.z) * Math.min(1, t * 1.6);
      y = hole.cupY + R - t * t * 0.2;
    } else if (b.state === "water") {
      sink = Math.min(1, m.stateTime / 0.5);
      y = POOL_Y + R * 0.6 - sink * 0.3;
      visible = sink < 1;
    } else if (b.state === "pipe") visible = false;

    const prev = m.shown.clone();
    m.shown.set(x, y, z);
    m.mesh.visible = visible;
    m.mesh.position.set(x + o.x, y, z + o.z);
    m.mesh.scale.setScalar(0.2 + 0.8 * m.pop);
    // Roll: turn about the axis across the way it moved, by the distance over the radius.
    if (!m.fresh && visible && b.state !== "cup") {
      const dx = x - prev.x, dz = z - prev.z, d = Math.hypot(dx, dz);
      if (d > 1e-5 && d < 1) {
        m.mesh.quaternion.premultiply(this.q.setFromAxisAngle(this.axis.set(dz / d, 0, -dx / d), d / R));
      }
    }
    m.blob.visible = visible && (b.state === "rest" || b.state === "roll");
    m.blob.position.set(x + o.x, S.h + 0.004, z + o.z);

    // The tag: number always; the name too unless balls are crowded together.
    const playing = game.phase === "play" || game.phase === "intro";
    m.tag.visible = playing && visible && !p.done && b.state !== "water";
    if (m.tag.visible) {
      m.setTag(p.name ?? "", playerNumber(p.color ?? 0), !rack?.crowd);
      m.tag.position.set(x + o.x, y + R, z + o.z);
    }

    // The aim line, for players lining up a putt (not the computer's).
    const aiming = game.phase === "play" && p.kind !== "bot" && canPutt(p) && p.strokes < MAX_STROKES;
    m.aim.visible = aiming;
    if (aiming) this.aimLine(m, hole, o, x, z, p.aim ?? 0);

    // The trail: a point every so often while rolling; it fades out once the ball stops.
    m.sinceTrail += dt;
    if (b.state === "roll" && m.sinceTrail >= TRAIL_EVERY) {
      m.sinceTrail = 0;
      m.points.unshift({ x: x + o.x, y: S.h + 0.012, z: z + o.z, age: 0 });
      if (m.points.length > TRAIL) m.points.length = TRAIL;
    }
    for (const pt of m.points) pt.age += dt;
    this.trailMesh(m);
    m.fresh = false;
  }

  aimLine(m, hole, o, x, z, angle) {
    const pos = m.aim.geometry.attributes.position;
    const dx = Math.sin(angle), dz = -Math.cos(angle);
    const w = 0.042;
    for (let i = 0; i <= AIM_SEGS; i++) {
      const s = R * 1.4 + (i / AIM_SEGS) * AIM_LEN;
      const px = x + dx * s, pz = z + dz * s;
      surface(hole, px, pz, S);
      const yy = S.h + 0.012;
      pos.setXYZ(i * 2, px - dz * w + o.x, yy, pz + dx * w + o.z);
      pos.setXYZ(i * 2 + 1, px + dz * w + o.x, yy, pz - dx * w + o.z);
    }
    pos.needsUpdate = true;
  }

  trailMesh(m) {
    const pos = m.trail.geometry.attributes.position, col = m.trail.geometry.attributes.color;
    const pts = m.points;
    m.trail.visible = pts.length > 1;
    if (!m.trail.visible) return;
    for (let i = 0; i < TRAIL; i++) {
      const p = pts[Math.min(i, pts.length - 1)];
      const q = pts[Math.min(i + 1, pts.length - 1)] ?? p;
      const r = pts[Math.min(Math.max(0, i - 1), pts.length - 1)];
      let dx = r.x - q.x, dz = r.z - q.z;
      const l = Math.hypot(dx, dz) || 1;
      dx /= l; dz /= l;
      const k = i < pts.length ? (1 - i / TRAIL) * Math.max(0, 1 - p.age / 0.9) : 0;
      const w = 0.05 * (0.4 + 0.6 * (1 - i / TRAIL));
      pos.setXYZ(i * 2, p.x - dz * w, p.y, p.z + dx * w);
      pos.setXYZ(i * 2 + 1, p.x + dz * w, p.y, p.z - dx * w);
      const c = m.color;
      const a = k * 0.55;
      col.setXYZ(i * 2, c.r * a, c.g * a, c.b * a);
      col.setXYZ(i * 2 + 1, c.r * a, c.g * a, c.b * a);
    }
    pos.needsUpdate = true;
    col.needsUpdate = true;
  }

  dispose() {
    for (const m of this.models.values()) m.dispose();
    this.models.clear();
  }
}
