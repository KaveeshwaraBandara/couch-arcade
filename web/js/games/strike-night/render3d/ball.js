// The bowling balls: the one in play (placed from the game every frame), and everyone's ball
// waiting on the ball return. Each bowler's ball is their colour in swirled resin.
import * as THREE from "three";
import { COLORS } from "../../../sim/constants.js";
import { M, toWorld, toQuat } from "./units.js";
import { BALL_RADIUS, AIM_RANGE } from "../constants.js";
import { ballSkin } from "./textures.js";

const R = BALL_RADIUS * M;
const mats = new Map(); // colour → material (shared)

export function ballMaterial(hex) {
  if (!mats.has(hex)) {
    mats.set(hex, new THREE.MeshPhysicalMaterial({
      map: ballSkin(hex), roughness: 0.28, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.04, envMapIntensity: 1.1,
    }));
  }
  return mats.get(hex);
}

const colorOf = (p) => COLORS[p.color % COLORS.length];

export class BallView {
  constructor(scene, ballReturn) {
    this.geo = new THREE.SphereGeometry(R, 64, 40);
    this.mesh = new THREE.Mesh(this.geo, ballMaterial(COLORS[0]));
    this.mesh.castShadow = true;
    scene.add(this.mesh);
    this.ret = ballReturn;
    this.rack = []; // meshes on the ball return
    this.rackKey = "";
    this.waitQ = new THREE.Quaternion().setFromEuler(new THREE.Euler(-0.5, 0.3, 0)); // holes up, toward the bowler
    this.scene = scene;
  }

  // Shows the ball in play: rolling (from the physics), or waiting at the foul line to be bowled.
  update(game) {
    const bowler = game.players?.get(game.order?.[game.turn]);
    const m = this.mesh;
    let shown = false;
    if (game.ball && bowler) {
      const b = game.ball;
      toWorld(b.x, b.y, b.z, m.position);
      toQuat(b.q, m.quaternion);
      shown = b.y > -60; // gone once it has dropped deep into the pit
    } else if (bowler && (game.phase === "intro" || game.phase === "aim")) {
      m.position.set(game.aim * AIM_RANGE * M, R, 0.3);
      m.quaternion.copy(this.waitQ);
      shown = true;
    }
    m.visible = shown;
    if (bowler) m.material = ballMaterial(colorOf(bowler));
    this.updateRack(game, shown ? bowler?.pid : null);
  }

  // Everyone's ball on the return rack, except the one being bowled.
  updateRack(game, inPlay) {
    const list = (game.order?.length ? game.order : [...(game.players?.keys() ?? [])]).map((pid) => game.players.get(pid)).filter(Boolean);
    const key = list.map((p) => `${p.pid}:${p.color}:${p.pid === inPlay}`).join("|");
    if (key === this.rackKey) return;
    this.rackKey = key;
    for (const m of this.rack) m.removeFromParent();
    this.rack = [];
    list.filter((p) => p.pid !== inPlay).slice(0, this.ret.slots.length).forEach((p, i) => {
      const m = new THREE.Mesh(this.geo, ballMaterial(colorOf(p)));
      m.position.copy(this.ret.slots[i]);
      m.quaternion.setFromEuler(new THREE.Euler(i * 1.3, i * 2.1, 0));
      m.castShadow = true;
      this.scene.add(m);
      this.rack.push(m);
    });
  }

  dispose() {
    this.geo.dispose();
  }
}
