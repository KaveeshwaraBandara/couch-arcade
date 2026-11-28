// While the bowler lines up: a dotted line of light on the lane from the ball toward the pins,
// fading with distance, plus a glowing ring round the board it crosses at the arrows. It follows
// the aim smoothly and fades out the moment the ball is let go.
import * as THREE from "three";
import { M } from "./units.js";
import { AIM_RANGE } from "../constants.js";

const LENGTH = 11; // metres of guide down the lane

export class AimGuide {
  constructor(scene) {
    const c = document.createElement("canvas");
    c.width = 32;
    c.height = 1024;
    const g = c.getContext("2d");
    for (let y = 0; y < 1024; y += 40) {
      const far = 1 - y / 1024; // the top of the picture is the far end
      g.fillStyle = `rgba(255,201,74,${0.15 + 0.85 * (1 - far) ** 1.4})`;
      g.fillRect(9, y, 14, 22);
    }
    const tex = new THREE.CanvasTexture(c);
    tex.colorSpace = THREE.SRGBColorSpace;
    this.mat = new THREE.MeshBasicMaterial({ map: tex, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, toneMapped: false, opacity: 0 });
    const geo = new THREE.PlaneGeometry(0.035, LENGTH);
    geo.rotateX(-Math.PI / 2);
    this.line = new THREE.Mesh(geo, this.mat);
    this.line.layers.set(1); // not mirrored in the lane
    this.line.renderOrder = 2;
    this.line.position.set(0, 0.002, -0.35 - LENGTH / 2);
    scene.add(this.line);
    this.x = 0;
  }

  update(game, dt) {
    const aiming = game.phase === "intro" || game.phase === "aim";
    const want = game.aim * AIM_RANGE * M;
    this.x += (want - this.x) * (1 - Math.exp(-dt * 14));
    this.line.position.x = this.x;
    const target = aiming ? 0.9 : 0;
    this.mat.opacity += (target - this.mat.opacity) * (1 - Math.exp(-dt * (aiming ? 4 : 12)));
    this.line.visible = this.mat.opacity > 0.01;
  }
}
