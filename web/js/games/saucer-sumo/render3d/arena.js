// The floating arena: 91 hexagonal tiles, each a tapered steel plate with a glowing rim and a hover
// pad underneath, over a big anti-gravity engine in the middle. The two safe middle rings have gold
// rims (they never fall). A tile about to drop shakes, its cracks glow red, then it tumbles away into
// the clouds; when a new round starts the missing tiles fly back up into place.
// All tiles are drawn with a few instanced meshes (one draw call each), so 91 tiles cost little.
import * as THREE from "three";
import { canvasTex, rand } from "../../../render3d/util.js";
import { TILES } from "../sim/arena.js";
import { TILE, SAFE_RING, WARN_TIME, TILE_FALL_TIME } from "../constants.js";

const N = TILES.length;
const THICK = 0.75; // how deep a tile is, top to hover pad
const FALL_G = 12; // how fast a dropped tile falls (drawing only: slower than a saucer, it's big)
const RISE_TIME = 0.9; // seconds for a tile to fly back up at a new round

const RIM = {
  outer: new THREE.Color(0x2fd0ff).multiplyScalar(0.75),
  outerAlt: new THREE.Color(0x4f86ff).multiplyScalar(0.7),
  safe: new THREE.Color(0xffc24a).multiplyScalar(1.1),
  warn: new THREE.Color(0xff3b3b).multiplyScalar(2.2),
};
const CRACK = new THREE.Color(0xff3a20);

// The top of a tile: a dark steel plate with an inset panel, little bolts and fine brushing.
function plateTexture() {
  return canvasTex(256, 256, (g, w) => {
    const c = w / 2;
    const hexPath = (r) => {
      g.beginPath();
      for (let i = 0; i < 6; i++) {
        const a = Math.PI / 2 + (i * Math.PI) / 3; // a corner pointing along z, like the tiles
        g.lineTo(c + Math.cos(a) * r, c + Math.sin(a) * r);
      }
      g.closePath();
    };
    g.fillStyle = "#8a90b2";
    g.fillRect(0, 0, w, w);
    const r = rand(17);
    for (let i = 0; i < 900; i++) { // brushed metal
      const v = 110 + r() * 50;
      g.strokeStyle = `rgba(${v},${v + 4},${v + 22},0.18)`;
      g.beginPath();
      const y = r() * w, x = r() * w;
      g.moveTo(x, y);
      g.lineTo(x + 20 + r() * 50, y + (r() - 0.5) * 2);
      g.stroke();
    }
    const inset = g.createLinearGradient(0, 0, w, w);
    inset.addColorStop(0, "#6e7496");
    inset.addColorStop(1, "#555a7c");
    g.fillStyle = inset;
    hexPath(c * 0.72);
    g.fill();
    g.lineWidth = 3;
    g.strokeStyle = "rgba(20,22,40,0.9)";
    g.stroke();
    g.lineWidth = 1.5;
    g.strokeStyle = "rgba(170,180,230,0.35)";
    hexPath(c * 0.75);
    g.stroke();
    for (let i = 0; i < 6; i++) { // a bolt in each corner
      const a = Math.PI / 2 + (i * Math.PI) / 3;
      const x = c + Math.cos(a) * c * 0.86, y = c + Math.sin(a) * c * 0.86;
      g.fillStyle = "#23263a";
      g.beginPath();
      g.arc(x, y, 5, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#9aa2c8";
      g.beginPath();
      g.arc(x - 1, y - 1, 2.5, 0, Math.PI * 2);
      g.fill();
    }
  });
}

// Cracks for the warning glow: bright lines on black (it's drawn added on top, so black is clear).
function crackTexture() {
  return canvasTex(256, 256, (g, w) => {
    g.fillStyle = "rgb(40,40,40)"; // a faint glow over the whole tile…
    g.fillRect(0, 0, w, w);
    const r = rand(23), c = w / 2;
    g.strokeStyle = "#fff";
    g.lineCap = "round";
    const branch = (x, y, a, len, width) => { // …and brighter cracks running out from the middle
      for (let s = 0; s < 6 && len > 4; s++) {
        const nx = x + Math.cos(a) * len * 0.25, ny = y + Math.sin(a) * len * 0.25;
        g.lineWidth = width;
        g.beginPath();
        g.moveTo(x, y);
        g.lineTo(nx, ny);
        g.stroke();
        x = nx; y = ny; a += (r() - 0.5) * 0.9; width *= 0.85;
        if (r() < 0.3) branch(x, y, a + (r() < 0.5 ? 0.8 : -0.8), len * 0.6, width * 0.8);
      }
    };
    for (let i = 0; i < 7; i++) branch(c + (r() - 0.5) * 20, c + (r() - 0.5) * 20, (i / 7) * Math.PI * 2 + r() * 0.5, 170, 4);
    g.globalCompositeOperation = "destination-in"; // keep them inside the hexagon
    const hex = new Path2D();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 2 + (i * Math.PI) / 3;
      hex.lineTo(c + Math.cos(a) * c, c + Math.sin(a) * c);
    }
    g.fill(hex);
  });
}

// A hexagonal ring lying flat, corners pointing along z like the tiles.
function hexRing(inner, outer) {
  const geo = new THREE.RingGeometry(inner, outer, 6, 1);
  geo.rotateZ(Math.PI / 6);
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, 0.006, 0); // just above the plate, so the two don't flicker
  return geo;
}

export class ArenaView {
  constructor(scene) {
    this.group = new THREE.Group();
    scene.add(this.group);
    this.time = 0;

    // The tile itself: a hexagonal plate that tapers underneath. Cylinders with six sides already
    // put a corner along z. Three materials: sides, top plate, hover pad underneath.
    const body = new THREE.CylinderGeometry(TILE * 0.955, TILE * 0.62, THICK, 6, 1);
    body.translate(0, -THICK / 2, 0);
    const plate = plateTexture();
    const mats = [
      new THREE.MeshStandardMaterial({ color: 0x3a3d58, metalness: 0.75, roughness: 0.45 }),
      new THREE.MeshStandardMaterial({ map: plate, metalness: 0.25, roughness: 0.6 }),
      new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3fd8ff).multiplyScalar(0.9) }),
    ];
    this.tiles = new THREE.InstancedMesh(body, mats, N);
    this.tiles.receiveShadow = true;
    this.tiles.castShadow = true;
    // Each tile's colour (the plate is tinted: the safe middle is warmer, the rings alternate).
    TILES.forEach((t) => {
      const c = t.ring <= SAFE_RING ? new THREE.Color(0xfff1de) : t.ring % 2 ? new THREE.Color(0xe8ebf4) : new THREE.Color(0xd4d8e6);
      this.tiles.setColorAt(t.i, c);
    });

    this.rims = new THREE.InstancedMesh(hexRing(TILE * 0.88, TILE * 0.95), new THREE.MeshBasicMaterial({ toneMapped: false }), N);
    this.cracks = new THREE.InstancedMesh(
      new THREE.CircleGeometry(TILE * 0.95, 6).rotateZ(Math.PI / 6).rotateX(-Math.PI / 2),
      new THREE.MeshBasicMaterial({ map: crackTexture(), blending: THREE.AdditiveBlending, transparent: true, depthWrite: false, toneMapped: false }),
      N,
    );
    this.rims.renderOrder = 1;
    this.cracks.renderOrder = 2;
    for (const m of [this.tiles, this.rims, this.cracks]) {
      m.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
      m.frustumCulled = false; // tiles move about; the arena is always in view anyway
      this.group.add(m);
    }

    // What each tile is doing, as this screen last saw it.
    const r = rand(31);
    this.anim = TILES.map(() => ({
      state: 0, since: 0, hidden: false, rising: -1,
      spin: new THREE.Vector3(r() - 0.5, r() * 0.3, r() - 0.5).normalize(), spinRate: 1.5 + r() * 2.5,
      drift: new THREE.Vector2(r() - 0.5, r() - 0.5),
    }));
    this.first = true;
    this.engine = this.buildEngine();
    this.m = new THREE.Matrix4();
    this.q = new THREE.Quaternion();
    this.v = new THREE.Vector3();
    this.s = new THREE.Vector3();
    this.c = new THREE.Color();
  }

  // The anti-gravity engine under the middle: a dark cone with glowing rings and a spinning collar,
  // and a soft beam of light pointing down into the clouds.
  buildEngine() {
    const g = new THREE.Group();
    const steel = new THREE.MeshStandardMaterial({ color: 0x2a2c40, metalness: 0.8, roughness: 0.4 });
    const profile = [[3.1, -0.7], [3.0, -1.2], [2.4, -2.2], [1.6, -3.4], [1.0, -4.6], [0.55, -5.8], [0.2, -6.6], [0, -6.8]]
      .map(([x, y]) => new THREE.Vector2(x, y));
    const cone = new THREE.Mesh(new THREE.LatheGeometry(profile, 36), steel);
    g.add(cone);
    const glow = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x3fd8ff).multiplyScalar(1.6), toneMapped: false });
    for (const [r, y] of [[2.72, -1.7], [1.95, -2.85], [1.25, -4.05], [0.75, -5.2]]) {
      const ring = new THREE.Mesh(new THREE.TorusGeometry(r, 0.05, 6, 48), glow);
      ring.rotation.x = Math.PI / 2;
      ring.position.y = y;
      g.add(ring);
    }
    // A collar with six thrusters that turns slowly.
    const collar = new THREE.Group();
    const torus = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.16, 8, 64), steel);
    torus.rotation.x = Math.PI / 2;
    collar.add(torus);
    const pod = new THREE.CylinderGeometry(0.28, 0.2, 0.55, 12);
    const podGlow = new THREE.CircleGeometry(0.2, 16).rotateX(Math.PI / 2);
    for (let i = 0; i < 6; i++) {
      const a = (i / 6) * Math.PI * 2;
      const p = new THREE.Mesh(pod, steel);
      p.position.set(Math.cos(a) * 3.4, -0.1, Math.sin(a) * 3.4);
      collar.add(p);
      const light = new THREE.Mesh(podGlow, glow);
      light.position.set(Math.cos(a) * 3.4, -0.38, Math.sin(a) * 3.4);
      collar.add(light);
    }
    collar.position.y = -1.6;
    g.add(collar);
    // The beam: a long cone of light, brightest at the top, fading to nothing.
    const beamTex = canvasTex(4, 128, (c, w, h) => {
      const gr = c.createLinearGradient(0, 0, 0, h);
      gr.addColorStop(0, "rgba(120,220,255,0.22)");
      gr.addColorStop(1, "rgba(120,220,255,0)");
      c.fillStyle = gr;
      c.fillRect(0, 0, w, h);
    });
    const beam = new THREE.Mesh(
      new THREE.CylinderGeometry(0.5, 4, 9, 32, 1, true), // down to just above the clouds
      new THREE.MeshBasicMaterial({ map: beamTex, transparent: true, blending: THREE.AdditiveBlending, depthWrite: false, side: THREE.DoubleSide, fog: false }),
    );
    beam.position.y = -6.6 - 4.5;
    g.add(beam);
    this.group.add(g);
    return { group: g, collar, glow, beam };
  }

  // Plays out the tiles' states (0 solid, 1 warning, 2 gone) as this screen sees them change.
  update(game, dt) {
    this.time += dt;
    const states = game.tiles ?? [];
    const t = this.time;
    for (const tile of TILES) {
      const a = this.anim[tile.i];
      const st = states[tile.i] ?? 0;
      if (st !== a.state) {
        // Back to solid from gone: a new round, so it flies back up. Gone on the first frame we
        // see (a screen joining mid-round): it's simply not there.
        if (st === 0 && a.state === 2) a.rising = t + tile.ring * 0.06;
        a.hidden = st === 2 && this.first;
        a.state = st;
        a.since = t;
      }
      this.place(tile, a, t);
    }
    this.first = false;
    for (const m of [this.tiles, this.rims, this.cracks]) m.instanceMatrix.needsUpdate = true;
    this.rims.instanceColor.needsUpdate = true;
    this.cracks.instanceColor.needsUpdate = true;

    this.engine.collar.rotation.y += dt * 0.25;
    this.engine.glow.color.setRGB(0.25, 0.85, 1).multiplyScalar(1.3 + Math.sin(t * 2.2) * 0.25);
    this.engine.beam.material.opacity = 0.8 + Math.sin(t * 3.1) * 0.2;
  }

  place(tile, a, t) {
    const { m, q, v, s, c } = this;
    let x = tile.x, y = 0, z = tile.z, scale = 1;
    q.identity();
    let rim = tile.ring <= SAFE_RING ? RIM.safe : tile.ring % 2 ? RIM.outer : RIM.outerAlt;
    let crack = 0;
    if (a.state === 1) {
      // Warning: it shakes harder and sinks a little as the moment comes, and the cracks glow.
      const k = Math.min(1, (t - a.since) / WARN_TIME);
      const shake = 0.012 + k * k * 0.05;
      x += Math.sin(t * 61 + tile.i) * shake;
      z += Math.cos(t * 53 + tile.i * 1.7) * shake;
      y -= k * k * 0.08;
      const pulse = 0.5 + 0.5 * Math.sin(t * (9 + k * 14));
      rim = c.copy(RIM.warn).multiplyScalar(0.5 + pulse * 0.6);
      crack = 0.35 + k * 0.9 + pulse * 0.35;
    } else if (a.state === 2) {
      // Gone: it falls, tumbling and drifting outward, then is hidden once it's in the clouds.
      const f = t - a.since;
      if (a.hidden || f > TILE_FALL_TIME) scale = 0;
      y = -0.5 * FALL_G * f * f;
      const out = Math.hypot(tile.x, tile.z) || 1;
      x += (tile.x / out) * f * 0.8 + a.drift.x * f;
      z += (tile.z / out) * f * 0.8 + a.drift.y * f;
      q.setFromAxisAngle(a.spin, f * a.spinRate);
      rim = c.copy(RIM.warn).multiplyScalar(Math.max(0, 0.6 - f * 0.4));
      crack = Math.max(0, 1 - f);
    } else if (a.rising >= 0) {
      // A new round: it flies back up from below, slowing as it clicks into place.
      const k = Math.max(0, Math.min(1, (t - a.rising) / RISE_TIME));
      const ease = 1 - (1 - k) ** 3;
      y = -9 * (1 - ease);
      q.setFromAxisAngle(a.spin, (1 - ease) * 2.5);
      if (k >= 1) a.rising = -1;
    }
    v.set(x, y, z);
    s.setScalar(scale);
    m.compose(v, q, s);
    this.tiles.setMatrixAt(tile.i, m);
    this.rims.setMatrixAt(tile.i, m);
    v.y += 0.012; // the cracks lie just on top of the plate
    m.compose(v, q, s);
    this.cracks.setMatrixAt(tile.i, m);
    this.rims.setColorAt(tile.i, rim);
    this.cracks.setColorAt(tile.i, c.copy(CRACK).multiplyScalar(crack));
  }
}
