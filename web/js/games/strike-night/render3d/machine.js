// The pinsetter, as seen from the lane: between balls the sweep bar drops in front of the pins and
// clears the knocked-down ones into the pit while the deck lifts the standing pins out of the way
// and sets them back; after a frame it brings down a fresh set of ten. Only for show: the game has
// already decided which pins are where (rack.js), this just animates getting there.
import * as THREE from "three";
import { M, LH, OUTER, HEAD, DECK_END, MASK_BOTTOM, toWorld, toQuat } from "./units.js";

const BAR_UP = MASK_BOTTOM + 0.05, BAR_DOWN = 0.07;
const BAR_FRONT = HEAD + 0.32, BAR_BACK = DECK_END - 0.05;
const DECK_UP = MASK_BOTTOM + 0.1, DECK_HOLD = 0.44; // the setting deck's underside: hidden, and holding pins by their heads
const LIFT = 0.48; // how high standing pins are lifted while the deck is swept
const ease = (t) => (t <= 0 ? 0 : t >= 1 ? 1 : t * t * (3 - 2 * t));
const span = (t, a, b) => ease((t - a) / (b - a));

export class Pinsetter {
  constructor(scene, pinGeo, pinMat) {
    const dark = new THREE.MeshStandardMaterial({ color: 0x1c1a26, roughness: 0.4, metalness: 0.6 });
    // The sweep bar: a wide dark board with a neon edge along the bottom.
    this.bar = new THREE.Group();
    const board = new THREE.Mesh(new THREE.BoxGeometry(OUTER * 2 - 0.02, 0.16, 0.03), dark);
    board.position.y = 0.08;
    board.castShadow = true;
    const edge = new THREE.Mesh(new THREE.BoxGeometry(OUTER * 2 - 0.04, 0.012, 0.035), new THREE.MeshBasicMaterial({ color: new THREE.Color(0xffc94a).multiplyScalar(1.8), toneMapped: false }));
    edge.position.y = 0.006;
    this.bar.add(board, edge);
    // The setting deck: a plate that comes down over the pins.
    this.deck = new THREE.Mesh(new THREE.BoxGeometry(LH * 2 - 0.02, 0.05, 1.0), dark);
    this.deck.castShadow = true;
    scene.add(this.bar, this.deck);
    // Knocked-down pins being swept away (copies of how they lay when the sweep started).
    this.ghosts = Array.from({ length: 10 }, () => {
      const m = new THREE.Mesh(pinGeo, pinMat);
      m.castShadow = true;
      m.visible = false;
      scene.add(m);
      return m;
    });
    this.anim = null; // { kind: "sweep" | "fresh", t, ghosts: [{ x, y, z, q }] }
    this.lift = new Array(10).fill(0);
    this.hidden = new Array(10).fill(false);
    this.rest();
  }

  rest() {
    this.bar.position.set(0, BAR_UP, BAR_FRONT);
    this.deck.position.set(0, DECK_UP, HEAD - 0.45);
    this.bar.visible = this.deck.visible = false;
    for (const g of this.ghosts) g.visible = false;
    this.lift.fill(0);
    this.hidden.fill(false);
  }

  // A new animation: "sweep" (between balls) or "fresh" (a new set of ten). `before` is how the
  // pins lay just before the game cleared them.
  start(kind, before, after) {
    this.anim = { kind, t: 0, ghosts: before.filter((p) => p.state !== "gone" && (kind === "fresh" || p.state === "down")).map((p) => ({ ...p, q: [...p.q] })), keep: after.map((p) => p.state === "up") };
    this.anim.ghosts.forEach((p, i) => {
      const m = this.ghosts[i];
      toWorld(p.x, p.y, p.z, m.position);
      toQuat(p.q, m.quaternion);
      m.visible = true;
    });
  }

  // The ball has been let go: finish at once.
  finish() {
    this.anim = null;
    this.rest();
  }

  get busy() { return !!this.anim; }

  update(dt) {
    const a = this.anim;
    if (!a) return;
    a.t += dt;
    const t = a.t;
    this.bar.visible = this.deck.visible = true;
    const fresh = a.kind === "fresh";
    // 1. The bar drops in front of the pins.
    let barY = BAR_UP - (BAR_UP - BAR_DOWN) * span(t, 0, 0.3);
    // 2. Between balls, the deck comes down over the standing pins and lifts them out of the way.
    let deckY = DECK_UP - (DECK_UP - DECK_HOLD) * (fresh ? 0 : span(t, 0.3, 0.65));
    const lifted = fresh ? 0 : span(t, 0.7, 1.0) - span(t, 1.55, 1.95);
    deckY += LIFT * lifted;
    // 3. The bar sweeps back to the pit and returns.
    const sweepFrom = fresh ? 0.35 : 1.0;
    const back = span(t, sweepFrom, sweepFrom + 0.4);
    const home = span(t, sweepFrom + 0.5, sweepFrom + 0.85);
    const barZ = BAR_FRONT + (BAR_BACK - BAR_FRONT) * (back - home);
    // Ghost pins get pushed in front of the bar and drop off the back of the deck.
    a.ghosts.forEach((p, i) => {
      const m = this.ghosts[i];
      const z = Math.min(-p.z * M, barZ - 0.06);
      m.position.z = z;
      if (z < DECK_END + 0.02) m.position.y = Math.max(-0.5, m.position.y - dt * 3);
      m.visible = back < 1 || home > 0 ? m.position.y > -0.45 : false;
    });
    // 4. Fresh rack: the deck comes down with ten new pins and goes back up.
    let freshLift = 0;
    if (fresh) {
      const down = span(t, 1.1, 1.6), up = span(t, 1.75, 2.15);
      deckY = DECK_UP - (DECK_UP - DECK_HOLD) * (down - up);
      freshLift = (DECK_UP - DECK_HOLD) * (1 - down);
      // New pins hang under the deck until it has come down; then they stay on the deck.
      this.hidden.fill(t < 1.1);
    }
    // 5. Finally the bar goes up again.
    const raise = span(t, fresh ? 1.6 : 1.9, fresh ? 1.9 : 2.2);
    barY = barY + (BAR_UP - barY) * raise;
    this.bar.position.set(0, barY, barZ);
    this.deck.position.set(0, deckY + 0.025, HEAD - 0.45);
    for (let i = 0; i < 10; i++) this.lift[i] = fresh ? freshLift : a.keep[i] ? LIFT * lifted : 0;
    if (t > (fresh ? 2.25 : 2.3)) this.finish();
  }
}

