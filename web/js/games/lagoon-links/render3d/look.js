// The weather on the island: a clear tropical afternoon. A deep blue sky fading to a pale, hazy
// horizon, fair-weather clouds, a warm sun from behind the players' left shoulder (so the shadows
// fall away up the course, where everyone can see them), sky light from above, and an environment
// built from the same sky for reflections on the balls and the water.
import * as THREE from "three";
import { canvasTex, rand } from "../../../render3d/util.js";

export const SKY = {
  top: new THREE.Color(0x1f6fd1),
  mid: new THREE.Color(0x58a4ea),
  horizon: new THREE.Color(0xcfeaf7),
  fog: 0xbfe1f2,
};
export const SUN_DIR = new THREE.Vector3(-0.42, 0.78, 0.46).normalize();

export class LinksLook {
  constructor(engine) {
    const { scene, renderer } = engine;
    renderer.toneMappingExposure = 0.92;
    scene.background = SKY.top.clone();
    scene.fog = new THREE.Fog(SKY.fog, 120, 650);
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);
    this.sky = this.makeSky();
    this.clouds = this.makeClouds();

    this.hemi = new THREE.HemisphereLight(0xcfe8ff, 0x6b7a3a, 1.15);
    scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xfff1d6, 3.1));
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    sun.shadow.bias = -0.0003;
    sun.shadow.normalBias = 0.015;
    sun.shadow.camera.near = 1;
    sun.shadow.camera.far = 90;
    scene.add(sun, sun.target);
    this.fitShadow(0, 0, 14);

    scene.environment = this.makeEnvironment(renderer);
    scene.environmentIntensity = 0.7;
    this.time = 0;
  }

  // Shadows only where the camera is looking (a hole, or the whole island from above), so they
  // stay sharp. Snapped to the shadow map's texels so they don't shimmer as the camera glides.
  fitShadow(x, z, r) {
    const cam = this.sun.shadow.camera;
    r = Math.round(r * 2) / 2;
    if (cam.right !== r) {
      Object.assign(cam, { left: -r, right: r, top: r, bottom: -r });
      cam.updateProjectionMatrix();
    }
    const step = (2 * r) / this.sun.shadow.mapSize.x;
    x = Math.round(x / step) * step;
    z = Math.round(z / step) * step;
    this.sun.target.position.set(x, 0, z);
    this.sun.position.set(x + SUN_DIR.x * 50, SUN_DIR.y * 50, z + SUN_DIR.z * 50);
  }

  // A huge sphere painted from the zenith down to the hazy horizon, with the sun's glow.
  makeSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: { top: { value: SKY.top }, mid: { value: SKY.mid }, horizon: { value: SKY.horizon }, sun: { value: SUN_DIR } },
      vertexShader: `varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `uniform vec3 top, mid, horizon, sun; varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 c = mix(horizon, mid, smoothstep(0.0, 0.25, h));
          c = mix(c, top, smoothstep(0.2, 0.85, h));
          c = mix(c, horizon * 0.92, smoothstep(0.0, -0.2, h));
          float s = max(0.0, dot(normalize(vDir), sun));
          c += vec3(1.0, 0.93, 0.78) * (pow(s, 8.0) * 0.35 + pow(s, 400.0) * 6.0);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(1500, 32, 16), mat);
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  // Fair-weather cumulus round the horizon: billboards drawn from soft puffs, bright on top and a
  // little grey underneath, drifting slowly.
  makeClouds() {
    const r = rand(17);
    const texs = [0, 1, 2].map((k) => canvasTex(512, 256, (g, w, h) => {
      const rr = rand(40 + k);
      const puffs = 18 + k * 4;
      for (let pass = 0; pass < 2; pass++) {
        for (let i = 0; i < puffs; i++) {
          const t = i / puffs;
          const x = w * (0.12 + 0.76 * t + (rr() - 0.5) * 0.08);
          const top = Math.sin(Math.PI * t) ** 0.7;
          const rad = h * (0.12 + 0.2 * top * (0.7 + rr() * 0.5));
          const y = h * 0.74 - rad * (0.6 + rr() * 0.5) * (pass ? 1 : 0.6);
          const rg = g.createRadialGradient(x, y - rad * 0.3, rad * 0.1, x, y, rad);
          const shade = pass ? "255,255,255" : "196,212,230";
          rg.addColorStop(0, `rgba(${shade},${pass ? 0.95 : 0.8})`);
          rg.addColorStop(0.7, `rgba(${shade},${pass ? 0.6 : 0.5})`);
          rg.addColorStop(1, `rgba(${shade},0)`);
          g.fillStyle = rg;
          g.beginPath();
          g.arc(x, y, rad, 0, Math.PI * 2);
          g.fill();
        }
      }
      // A flat bottom.
      g.globalCompositeOperation = "destination-out";
      const fade = g.createLinearGradient(0, h * 0.7, 0, h * 0.86);
      fade.addColorStop(0, "rgba(0,0,0,0)");
      fade.addColorStop(1, "rgba(0,0,0,1)");
      g.fillStyle = fade;
      g.fillRect(0, h * 0.7, w, h * 0.3);
    }));
    const out = [];
    for (let i = 0; i < 16; i++) {
      const s = new THREE.Sprite(new THREE.SpriteMaterial({ map: texs[i % 3], fog: false, depthWrite: false, transparent: true, opacity: 0.92 }));
      const a = (i / 16) * Math.PI * 2 + r() * 0.3, d = 700 + r() * 400;
      const size = 160 + r() * 200;
      s.position.set(Math.cos(a) * d, 50 + r() * 90, Math.sin(a) * d);
      s.scale.set(size * 2, size, 1);
      s.renderOrder = -9;
      s.userData = { a, d, speed: 0.002 + r() * 0.002 };
      this.group.add(s);
      out.push(s);
    }
    return out;
  }

  // A tiny copy of the sky with the sun and the lawn, blurred, for reflections.
  makeEnvironment(renderer) {
    const room = new THREE.Scene();
    const sky = this.sky.clone();
    sky.geometry = new THREE.SphereGeometry(50, 32, 16);
    room.add(sky);
    const panel = (w, h, color, k, pos) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.copy(pos);
      m.lookAt(0, 0, 0);
      room.add(m);
    };
    panel(9, 9, 0xfff3dc, 6, SUN_DIR.clone().multiplyScalar(40));
    panel(80, 80, 0x5d8a46, 0.55, new THREE.Vector3(0, -18, 0));
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(room, 0.03).texture;
    pmrem.dispose();
    sky.geometry.dispose();
    return env;
  }

  update(dt) {
    this.time += dt;
    for (const s of this.clouds) {
      const u = s.userData;
      u.a += u.speed * dt;
      s.position.x = Math.cos(u.a) * u.d;
      s.position.z = Math.sin(u.a) * u.d;
    }
  }
}
