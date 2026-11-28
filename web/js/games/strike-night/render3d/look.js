// Lighting for the alley at night: bright white light on the pin decks (the brightest thing in
// any bowling centre), warm light over the approach, dim violet "black light" everywhere else, and
// an environment for reflections built from the same lights (so pins and balls mirror the room).
import * as THREE from "three";
import { PITCH, HEAD, LANES, MASK_Z, MASK_BOTTOM } from "./units.js";
import { NEON } from "./alley.js";

export class AlleyLights {
  constructor(engine) {
    const { scene, renderer } = engine;
    this.engine = engine;
    renderer.toneMappingExposure = 0.8;
    scene.background = new THREE.Color(0x05040d);
    scene.fog = new THREE.Fog(0x05040d, 26, 60);
    this.hemi = new THREE.HemisphereLight(0x7a64ff, 0x140a26, 0.55);
    scene.add(this.hemi);

    // Pin deck lights, from the bottom edge of the masking unit. Ours casts the pins' shadows.
    this.decks = LANES.map((lane) => {
      const s = new THREE.SpotLight(0xfff3e4, lane === 0 ? 9 : 6, 6, 0.72, 0.55, 1.6);
      s.position.set(lane * PITCH, MASK_BOTTOM - 0.06, MASK_Z - 0.15);
      s.target.position.set(lane * PITCH, 0, HEAD - 0.45);
      if (lane === 0) {
        s.castShadow = true;
        s.shadow.mapSize.set(1024, 1024);
        s.shadow.bias = -0.0006;
        s.shadow.normalBias = 0.01;
        s.shadow.camera.near = 0.3;
        s.shadow.camera.far = 5;
      }
      scene.add(s, s.target);
      return s;
    });
    // Warm downlights over the approach; our lane's casts the ball's shadow.
    this.approach = [-1, 0, 1].map((k) => {
      const s = new THREE.SpotLight(0xffd8a8, k === 0 ? 30 : 18, 9, 0.85, 0.7, 1.5);
      s.position.set(k * PITCH * 1.5, 4.1, 1.2);
      s.target.position.set(k * PITCH * 1.5, 0, -0.5);
      if (k === 0) {
        s.castShadow = true;
        s.shadow.mapSize.set(1024, 1024);
        s.shadow.bias = -0.0005;
      }
      scene.add(s, s.target);
      return s;
    });
    // Black light down the length of the lanes: violet and pink washes.
    this.wash = [[-4, 0x6c5cff, 5], [-9, 0x4b5bff, 5], [-13.5, 0x8a5bff, 3.5]].map(([z, c, i]) => {
      const p = new THREE.PointLight(c, i, 9, 1.4);
      p.position.set(0, 3.4, z);
      scene.add(p);
      return p;
    });
    // Plain white light down the lanes from the ceiling, so the boards read as wood all the way.
    this.overhead = [-3.5, -8, -12.5].map((z) => {
      const s = new THREE.SpotLight(0xf4ecff, 13, 14, 1.15, 0.9, 1.2);
      s.position.set(0, 4.1, z);
      s.target.position.set(0, 0, z - 0.5);
      scene.add(s, s.target);
      return s;
    });
    this.base = { deck: this.decks.map((d) => d.intensity), wash: this.wash.map((w) => w.intensity) };

    scene.environment = this.makeEnvironment(renderer);
    scene.environmentIntensity = 0.6;
    this.flash = 0; // 0…1, a burst of light on a strike
    this.flashColor = new THREE.Color(0xffffff);
  }

  // A small room of glowing panels, blurred into an environment map: the pins' and balls'
  // reflections show bright ceiling lights, neon strips and the lit pin decks.
  makeEnvironment(renderer) {
    const room = new THREE.Scene();
    room.background = new THREE.Color(0x07050f);
    const glow = (color, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide });
    const panel = (w, h, mat, x, y, z, rx = 0, ry = 0) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), mat);
      m.position.set(x, y, z);
      m.rotation.set(rx, ry, 0);
      room.add(m);
    };
    for (let i = -2; i <= 2; i++) panel(0.8, 0.8, glow(0xfff0dc, 4), i * 2.2, 4, 1, Math.PI / 2); // ceiling lights
    panel(12, 0.9, glow(0xffffff, 2.5), 0, 0.6, -9); // the bright pin decks far ahead
    panel(12, 1.8, glow(0x2a1450, 1.5), 0, 2.2, -9); // the masking unit above them
    panel(0.15, 6, glow(NEON.pink, 3), -5, 1.5, -3, 0, Math.PI / 2);
    panel(0.15, 6, glow(NEON.cyan, 3), 5, 1.5, -3, 0, -Math.PI / 2);
    panel(14, 3, glow(0x1a1030, 1), 0, 1.5, 7, 0, Math.PI); // the seats and back wall
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(room, 0.03).texture;
    pmrem.dispose();
    return env;
  }

  // A burst of light (strike: the bowler's colour, spare: white).
  burst(color, amount = 1) {
    this.flash = Math.min(1, this.flash + amount);
    this.flashColor.set(color);
  }

  update(dt) {
    this.flash = Math.max(0, this.flash - dt * 0.9);
    const f = this.flash;
    this.decks.forEach((d, i) => (d.intensity = this.base.deck[i] * (1 + f * 0.8)));
    this.wash.forEach((w, i) => {
      w.intensity = this.base.wash[i] * (1 + f * 3);
      if (f > 0) w.color.lerp(this.flashColor, Math.min(1, f));
    });
  }
}

