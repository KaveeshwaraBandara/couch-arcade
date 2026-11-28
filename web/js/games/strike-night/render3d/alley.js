// The bowling centre around our lane: five lanes of oiled maple and pine with their gutters,
// capping and kickbacks, the masking unit with the neon sign, the pit, the approach, the
// glow-in-the-dark carpet, black-light walls with neon art, the ceiling lights, the overhead score
// monitor and the ball return. Built once; everything here stands still (pins and balls are in
// pins.js and ball.js).
import * as THREE from "three";
import {
  M, LH, OUTER, CAP, PITCH, HEAD, DECK_END, KICK_FROM, PIT_END, APPROACH, LANES, MASK_Z, MASK_BOTTOM, MASK_TOP,
} from "./units.js";
import { PIN_SPOTS } from "../sim/rack.js";
import { KICKBACK_HEIGHT, GUTTER_DEPTH } from "../constants.js";
import { gutterProfile } from "../sim/lane-shape.js";
import { laneBoards, laneMarkings, MARK_LENGTH, deckSpots, cosmicCarpet, maskingArt, brushed } from "./textures.js";

const LANE_W = LH * 2;
const HALL = PITCH * LANES.length / 2 + 0.9; // from the middle to each side wall
const CEILING = 4.3;
const BACK = APPROACH + 6; // the back wall, behind the seats
export const NEON = { pink: 0xff3fa4, cyan: 0x3ff0ff, violet: 0x8a5bff, amber: 0xffc94a };

// A flat rectangle lying on the floor (y), from x0…x1 and Z z0…z1, with uv tiling every `tile` m.
function floorRect(x0, x1, z0, z1, y, mat, tileU = null, tileV = null) {
  const g = new THREE.PlaneGeometry(Math.abs(x1 - x0), Math.abs(z1 - z0));
  g.rotateX(-Math.PI / 2);
  if (tileU || tileV) {
    const uv = g.attributes.uv;
    for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * (tileU ? Math.abs(x1 - x0) / tileU : 1), uv.getY(i) * (tileV ? Math.abs(z1 - z0) / tileV : 1));
  }
  const m = new THREE.Mesh(g, mat);
  m.position.set((x0 + x1) / 2, y, (z0 + z1) / 2);
  m.receiveShadow = true;
  return m;
}

function box(w, h, d, mat, x, y, z) {
  const m = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
  m.position.set(x, y, z);
  m.castShadow = m.receiveShadow = true;
  return m;
}

// A glowing tube along points (neon art, strips): a bright core the bloom turns into a glow.
export function neonTube(points, color, radius = 0.012, closed = false) {
  const curve = new THREE.CatmullRomCurve3(points, closed, "centripetal");
  const geo = new THREE.TubeGeometry(curve, Math.max(8, points.length * 12), radius, 8, closed);
  const mat = new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(1.6), toneMapped: false });
  const m = new THREE.Mesh(geo, mat);
  m.userData.neon = color;
  return m;
}

export function buildAlley(reflection, { low = false } = {}) {
  const group = new THREE.Group();
  const reflective = []; // meshes that mirror the scene (they live on layer 1: not in their own reflection)
  const glowMats = []; // materials that pulse on a strike

  // ---------- Lanes ----------
  const wood = laneBoards(7);
  const tile = 6; // metres of lane per repeat of the board picture
  const laneMat = (tint, rough, strength = 1) => {
    const m = new THREE.MeshStandardMaterial({ map: wood.map, roughnessMap: wood.rough, color: tint, roughness: rough, metalness: 0, envMapIntensity: 0.2 });
    reflection.apply(m, strength);
    return m;
  };
  // Maple at the front and on the pin deck, pine in the middle; the front is oiled (glossy), the
  // back end dry (duller), as on a real lane.
  const front = laneMat(0xffffff, 0.55, 0.9), mid = laneMat(0xf8e2bc, 0.62, 0.75), deck = laneMat(0xfff4e6, 0.78, 0.35);
  const approachMat = laneMat(0xf2e2c8, 0.8, 0.4);
  const marks = new THREE.MeshStandardMaterial({ map: laneMarkings(LANE_W), transparent: true, roughness: 0.4, polygonOffset: true, polygonOffsetFactor: -2, depthWrite: false });
  const spotTex = deckSpots();
  const spotMat = new THREE.MeshBasicMaterial({ map: spotTex, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2 });
  const gutterMat = new THREE.MeshStandardMaterial({ color: 0x23242f, metalness: 0.75, roughness: 0.32 });
  const capMat = new THREE.MeshStandardMaterial({ color: 0x15131f, roughness: 0.35, metalness: 0.2 });
  const kickMat = new THREE.MeshStandardMaterial({ map: brushed(5, "#1b1830"), roughness: 0.55, metalness: 0.3 });
  const black = new THREE.MeshStandardMaterial({ color: 0x050508, roughness: 0.95 });

  const gutterGeo = gutterGeometry(DECK_END);
  for (const lane of LANES) {
    const cx = lane * PITCH;
    const sections = [[0, -4.88, front], [-4.88, -16.8, mid], [-16.8, DECK_END, deck]];
    for (const [z0, z1, mat] of sections) {
      const m = floorRect(cx - LH, cx + LH, z0, z1, 0, mat, null, tile);
      m.layers.set(1);
      reflective.push(m);
      group.add(m);
    }
    const mk = floorRect(cx - LH, cx + LH, 0, -MARK_LENGTH, 0.0004, marks);
    mk.receiveShadow = true;
    mk.layers.set(1);
    group.add(mk);
    for (const [x, z] of PIN_SPOTS) {
      const s = floorRect(cx + x * M - 0.045, cx + x * M + 0.045, -z * M + 0.045, -z * M - 0.045, 0.0005, spotMat);
      s.layers.set(1);
      group.add(s);
    }
    // Gutters on both sides.
    for (const side of [-1, 1]) {
      const g = new THREE.Mesh(gutterGeo, gutterMat);
      g.position.x = cx;
      g.scale.x = side;
      g.receiveShadow = true;
      group.add(g);
    }
    // The approach in front of this lane (all lanes share one run of boards, with a seam between).
    const ap = floorRect(cx - PITCH / 2 + 0.004, cx + PITCH / 2 - 0.004, 0.0, APPROACH, 0, approachMat, LANE_W, tile);
    ap.layers.set(1);
    reflective.push(ap);
    group.add(ap);
    // Kickbacks: the tall boards beside the pin deck, with a neon edge.
    for (const side of [-1, 1]) {
      const x = cx + side * (OUTER + 0.02);
      group.add(box(0.04, KICKBACK_HEIGHT * M + GUTTER_DEPTH * M, KICK_FROM - PIT_END, kickMat, x, (KICKBACK_HEIGHT * M - GUTTER_DEPTH * M) / 2, (KICK_FROM + PIT_END) / 2));
      const edge = neonTube([new THREE.Vector3(x - side * 0.022, KICKBACK_HEIGHT * M, KICK_FROM), new THREE.Vector3(x - side * 0.022, KICKBACK_HEIGHT * M, MASK_Z)], NEON.cyan, 0.006);
      group.add(edge);
    }
    // The pit: a dark hole behind the deck, and the black curtain at its back.
    group.add(box(OUTER * 2, 0.4, DECK_END - PIT_END, black, cx, -0.21, (DECK_END + PIT_END) / 2));
    group.add(box(OUTER * 2 + 0.1, 1.2, 0.05, black, cx, 0.4, PIT_END));
  }
  // Capping between the lanes, from the foul line to the kickbacks, each with a thin LED strip.
  for (let i = 0; i < LANES.length + 1; i++) {
    const x = (LANES[0] - 0.5 + i) * PITCH;
    group.add(box(CAP, 0.07, KICK_FROM, capMat, x, 0.01, KICK_FROM / 2));
    const strip = neonTube([new THREE.Vector3(x, 0.046, -0.05), new THREE.Vector3(x, 0.046, KICK_FROM + 0.05)], i % 2 ? NEON.pink : NEON.violet, 0.005);
    group.add(strip);
    glowMats.push(strip.material);
  }

  // ---------- The masking unit over the pins ----------
  const maskW = PITCH * LANES.length + 1.2, maskH = MASK_TOP - MASK_BOTTOM;
  const art = maskingArt(LANES, PITCH, maskW, maskH);
  const maskMat = new THREE.MeshStandardMaterial({ map: art.map, emissiveMap: art.glow, emissive: 0xffffff, emissiveIntensity: 1.1, roughness: 0.6 });
  glowMats.push(maskMat);
  const mask = new THREE.Mesh(new THREE.PlaneGeometry(maskW, maskH), maskMat);
  mask.position.set(0, (MASK_TOP + MASK_BOTTOM) / 2, MASK_Z);
  group.add(mask);
  // Its underside and the dark machinery space behind it.
  group.add(box(maskW, 0.06, MASK_Z - PIT_END, black, 0, MASK_BOTTOM + 0.03, (MASK_Z + PIT_END) / 2));
  group.add(box(maskW, MASK_TOP - MASK_BOTTOM, 0.05, black, 0, (MASK_TOP + MASK_BOTTOM) / 2, PIT_END - 0.4));
  // A light bar along the bottom edge of the masking unit, shining on the pins.
  // (Recessed behind a lip, so from the lane you see its glow on the pins rather than the tube.)
  const bar = new THREE.Mesh(new THREE.BoxGeometry(maskW, 0.02, 0.05), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff6e8).multiplyScalar(1.2), toneMapped: false }));
  bar.position.set(0, MASK_BOTTOM + 0.005, MASK_Z - 0.16);
  group.add(bar);
  group.add(box(maskW, 0.07, 0.03, black, 0, MASK_BOTTOM + 0.005, MASK_Z - 0.01));
  // Below the sign, between the masking unit and the floor: dark panels hide the hall behind.
  group.add(box(maskW, MASK_BOTTOM + 1.5, 0.05, black, 0, 0.2, PIT_END - 0.5));

  // ---------- Floor, walls, ceiling ----------
  const carpet = cosmicCarpet(3);
  const carpetMat = new THREE.MeshStandardMaterial({ map: carpet.map, emissiveMap: carpet.glow, emissive: 0xffffff, emissiveIntensity: 0.55, roughness: 0.95 });
  carpet.map.repeat.set(1, 1);
  group.add(floorRect(-HALL, HALL, APPROACH, BACK, -0.002, carpetMat, 2.4, 2.4));
  // Beside the outer lanes: more carpet, out to the walls.
  const sideCarpet = carpetMat.clone();
  sideCarpet.emissiveIntensity = 0.25;
  for (const s of [-1, 1]) group.add(floorRect(s * (PITCH * 2.5), s * HALL, APPROACH, MASK_Z, -0.002, sideCarpet, 2.4, 2.4));

  const wallMat = new THREE.MeshStandardMaterial({ color: 0x120c26, roughness: 0.9 });
  for (const s of [-1, 1]) {
    const w = box(0.1, CEILING, BACK - PIT_END, wallMat, s * HALL, CEILING / 2, (BACK + PIT_END) / 2);
    w.castShadow = false;
    group.add(w);
  }
  group.add(box(HALL * 2, CEILING, 0.1, wallMat, 0, CEILING / 2, BACK));
  group.add(box(HALL * 2, CEILING - MASK_TOP, 0.1, wallMat, 0, (CEILING + MASK_TOP) / 2, MASK_Z - 0.3));
  const ceilMat = new THREE.MeshStandardMaterial({ color: 0x0b0918, roughness: 0.95 });
  const ceil = floorRect(-HALL, HALL, BACK, MASK_Z - 0.3, CEILING, ceilMat);
  ceil.rotation.x = Math.PI;
  ceil.receiveShadow = false;
  group.add(ceil);

  // Neon art along both side walls: swooshes, rings and lightning in black-light colours.
  for (const s of [-1, 1]) group.add(wallArt(s * (HALL - 0.06), s));

  // Rows of round downlights in the ceiling (bright discs; the light itself comes from look.js).
  const discGeo = new THREE.CircleGeometry(0.07, 20);
  discGeo.rotateX(Math.PI / 2);
  const discMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0xfff1dc).multiplyScalar(1.2), toneMapped: false });
  const trimGeo = new THREE.RingGeometry(0.07, 0.11, 20);
  trimGeo.rotateX(Math.PI / 2);
  const trimMat = new THREE.MeshStandardMaterial({ color: 0x2a2838, metalness: 0.8, roughness: 0.3, side: THREE.DoubleSide });
  for (let z = BACK - 1.5; z > MASK_Z + 1; z -= 3.2) {
    for (const lane of LANES) {
      const d = new THREE.Mesh(discGeo, discMat);
      d.position.set(lane * PITCH + PITCH / 2, CEILING - 0.01, z);
      const trim = new THREE.Mesh(trimGeo, trimMat);
      trim.position.copy(d.position);
      group.add(d, trim);
    }
  }

  // ---------- Seats, the score monitor and the ball return ----------
  group.add(seating());
  const monitor = scoreMonitor();
  group.add(monitor.group);
  const ballReturn = ballReturnUnit(-PITCH / 2);
  group.add(ballReturn.group);

  // Everything here stands still: work out its matrices once.
  group.traverse((o) => { o.matrixAutoUpdate = false; o.updateMatrix(); });
  return { group, reflective, glowMats, monitor, ballReturn };
}

// A gutter's cross-section (the same one the physics uses), run from the foul line to the end of
// the deck. Built for the right side; the left one is the same mesh mirrored.
function gutterGeometry(endZ) {
  const profile = gutterProfile();
  const pos = [], idx = [];
  for (const z of [0.02, endZ - 0.02]) for (const [x, y] of profile) pos.push(x * M, y * M, z);
  const n = profile.length;
  for (let i = 0; i < n - 1; i++) {
    const a = i, b = i + 1, c = n + i, d = n + i + 1;
    idx.push(a, b, c, b, d, c);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

function wallArt(x, side) {
  const g = new THREE.Group();
  const P = (z, y) => new THREE.Vector3(x - side * 0.02, y, z);
  // A long double swoosh running toward the pins.
  for (const [color, y0, amp, ph] of [[NEON.pink, 1.6, 0.35, 0], [NEON.cyan, 1.35, 0.28, 1.4]]) {
    const pts = [];
    for (let z = APPROACH + 3; z > MASK_Z + 1; z -= 0.8) pts.push(P(z, y0 + Math.sin(z * 0.45 + ph) * amp));
    g.add(neonTube(pts, color, 0.014));
  }
  // A ringed planet and a few four-pointed stars.
  const ring = [], planet = [];
  for (let a = 0; a <= 24; a++) {
    const t = (a / 24) * Math.PI * 2;
    planet.push(P(-7 + Math.cos(t) * 0.45, 2.85 + Math.sin(t) * 0.45));
    ring.push(P(-7 + Math.cos(t) * 0.9, 2.85 + Math.sin(t) * 0.22 + Math.cos(t) * 0.12));
  }
  g.add(neonTube(planet, NEON.amber, 0.012, true));
  g.add(neonTube(ring, NEON.violet, 0.01, true));
  for (const [z, y, s] of [[-2.5, 3.1, 0.18], [-11, 2.6, 0.24], [2.5, 2.9, 0.15], [-14.5, 3.2, 0.14]]) {
    const star = [];
    for (let k = 0; k <= 8; k++) {
      const t = (k / 8) * Math.PI * 2, r = k % 2 ? s * 0.28 : s;
      star.push(P(z + Math.cos(t) * r, y + Math.sin(t) * r));
    }
    g.add(neonTube(star, NEON.cyan, 0.008, true));
  }
  // A lightning bolt near the pins.
  g.add(neonTube([P(-12.6, 3.3), P(-12.9, 2.75), P(-12.5, 2.8), P(-12.85, 2.2)], NEON.amber, 0.012));
  return g;
}

// Curved benches and a low table behind the approach, where the bowlers wait their turn.
function seating() {
  const g = new THREE.Group();
  const seat = new THREE.MeshStandardMaterial({ color: 0x3b1f6e, roughness: 0.55 });
  const base = new THREE.MeshStandardMaterial({ color: 0x18162a, roughness: 0.6, metalness: 0.4 });
  for (const lane of [-1.5, 0.5, 2.5]) {
    const cx = lane * PITCH - PITCH / 2 + PITCH / 2;
    const bench = new THREE.Mesh(new THREE.TorusGeometry(1.3, 0.22, 10, 32, Math.PI), seat);
    bench.rotation.x = -Math.PI / 2;
    bench.position.set(cx, 0.42, APPROACH + 3.2);
    bench.scale.set(1, 1, 0.9);
    bench.castShadow = bench.receiveShadow = true;
    g.add(bench);
    const table = new THREE.Mesh(new THREE.CylinderGeometry(0.4, 0.45, 0.5, 24), base);
    table.position.set(cx, 0.25, APPROACH + 2.4);
    table.castShadow = true;
    g.add(table);
  }
  return g;
}

// Where the score monitor hangs: over the foul line, facing the bowlers (the director films it).
export const MONITOR = { x: 0, y: 2.75, z: 1.0 };

// The score monitor hanging over the approach (its screen is drawn by scoreboard.js).
function scoreMonitor() {
  const group = new THREE.Group();
  const frame = new THREE.MeshStandardMaterial({ color: 0x101018, roughness: 0.4, metalness: 0.5 });
  const W = 1.5, H = 0.86;
  const body = new THREE.Mesh(new THREE.BoxGeometry(W + 0.08, H + 0.08, 0.08), frame);
  const screenMat = new THREE.MeshBasicMaterial({ color: 0xffffff, toneMapped: false });
  const screen = new THREE.Mesh(new THREE.PlaneGeometry(W, H), screenMat);
  screen.position.z = 0.041;
  const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, 1.0), frame);
  pole.position.y = H / 2 + 0.5;
  group.add(body, screen, pole);
  // Over the foul line, tipped down a little toward the bowlers, facing them.
  group.position.set(MONITOR.x, MONITOR.y, MONITOR.z);
  group.rotation.x = -0.16;
  return { group, screenMat, aspect: W / H };
}

// The ball return beside our approach: a hood where balls come back and a rack holding everyone's
// ball. setBalls() puts the bowlers' balls on it.
function ballReturnUnit(x) {
  const group = new THREE.Group();
  const body = new THREE.MeshStandardMaterial({ color: 0x2a1b4f, roughness: 0.35, metalness: 0.25 });
  const rail = new THREE.MeshStandardMaterial({ color: 0x9aa0b8, roughness: 0.25, metalness: 0.9 });
  const hood = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, 0.42, 28, 1, false, 0, Math.PI), body);
  hood.rotation.z = Math.PI / 2;
  hood.rotation.y = Math.PI / 2;
  hood.position.set(x, 0.52, 4.0);
  hood.castShadow = true;
  const stand = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.52, 0.5), body);
  stand.position.set(x, 0.26, 4.0);
  stand.castShadow = stand.receiveShadow = true;
  group.add(hood, stand);
  // Two rails sloping gently back toward the hood.
  for (const s of [-1, 1]) {
    const r = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.012, 1.7, 8), rail);
    r.rotation.x = Math.PI / 2 - 0.03;
    r.position.set(x + s * 0.07, 0.6, 5.05);
    group.add(r);
  }
  const leg = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.55, 0.06), body);
  leg.position.set(x, 0.28, 5.8);
  group.add(leg);
  const slots = Array.from({ length: 6 }, (_, i) => new THREE.Vector3(x, 0.71, 4.4 + i * 0.23));
  return { group, slots };
}
