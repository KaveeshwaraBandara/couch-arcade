// The world around the arena: high above a sea of clouds at dusk, with stars coming out, a ringed
// planet low in the sky and a few rocky islands floating in the distance. Also the lights, and an
// environment for reflections built from the same sky (so the saucers' metal mirrors it).
import * as THREE from "three";
import { canvasTex, rand } from "../../../render3d/util.js";

export const SKY = {
  top: new THREE.Color(0x070722),
  mid: new THREE.Color(0x24104a),
  horizon: new THREE.Color(0xd2557a),
  glow: new THREE.Color(0xffa25e), // round the sunset side of the horizon
  fog: 0x3a1a55,
};
const SUN_DIR = new THREE.Vector3(-0.55, 0.12, -0.83).normalize();
export const CLOUD_Y = -16; // metres below the floor

export class SumoLook {
  constructor(engine) {
    const { scene, renderer } = engine;
    renderer.toneMappingExposure = 0.95;
    scene.background = SKY.top.clone();
    scene.fog = new THREE.Fog(SKY.fog, 70, 340);
    this.scene = scene;
    this.group = new THREE.Group();
    scene.add(this.group);

    this.sky = this.makeSky();
    this.stars = this.makeStars();
    this.planet = this.makePlanet();
    this.clouds = this.makeClouds();
    this.islands = this.makeIslands();

    // A warm low sun from the sunset side casts the shadows; violet light fills from the sky,
    // and a cold rim light from behind picks out the saucers' edges.
    this.hemi = new THREE.HemisphereLight(0x9fb0ff, 0x4a1838, 0.85);
    scene.add(this.hemi);
    const sun = (this.sun = new THREE.DirectionalLight(0xffcfa8, 3.2));
    sun.position.copy(SUN_DIR).multiplyScalar(30).setY(22);
    sun.castShadow = true;
    sun.shadow.mapSize.set(2048, 2048);
    Object.assign(sun.shadow.camera, { left: -12, right: 12, top: 12, bottom: -12, near: 5, far: 70 });
    sun.shadow.bias = -0.0004;
    sun.shadow.normalBias = 0.02;
    scene.add(sun, sun.target);
    this.rim = new THREE.DirectionalLight(0x7fd8ff, 1.2);
    this.rim.position.set(6, 9, 18);
    scene.add(this.rim);

    scene.environment = this.makeEnvironment(renderer);
    scene.environmentIntensity = 0.8;
    this.time = 0;
  }

  // A big sphere around everything with the dusk colours painted on by height above the horizon.
  makeSky() {
    const mat = new THREE.ShaderMaterial({
      side: THREE.BackSide,
      depthWrite: false,
      fog: false,
      uniforms: {
        top: { value: SKY.top }, mid: { value: SKY.mid }, horizon: { value: SKY.horizon },
        glow: { value: SKY.glow }, sun: { value: SUN_DIR },
      },
      vertexShader: `varying vec3 vDir;
        void main() { vDir = normalize(position); gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); gl_Position.z = gl_Position.w; }`,
      fragmentShader: `uniform vec3 top, mid, horizon, glow, sun; varying vec3 vDir;
        void main() {
          float h = vDir.y;
          vec3 c = mix(horizon, mid, smoothstep(-0.02, 0.22, h));
          c = mix(c, top, smoothstep(0.2, 0.75, h));
          c = mix(c, mid * 0.8, smoothstep(0.0, -0.25, h)); // below the horizon: into the haze
          float s = max(0.0, dot(normalize(vDir), sun));
          c += glow * (pow(s, 6.0) * 0.55 + pow(s, 60.0) * 0.6) * smoothstep(-0.25, 0.1, h);
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const mesh = new THREE.Mesh(new THREE.SphereGeometry(900, 32, 16), mat);
    mesh.renderOrder = -10;
    mesh.frustumCulled = false;
    this.group.add(mesh);
    return mesh;
  }

  // Stars, only up where the sky is dark enough to see them.
  makeStars() {
    const r = rand(7), pos = [], col = [];
    for (let i = 0; i < 1400; i++) {
      const y = 0.18 + r() * 0.82, a = r() * Math.PI * 2, h = Math.sqrt(1 - y * y);
      pos.push(Math.cos(a) * h * 800, y * 800, Math.sin(a) * h * 800);
      const b = 0.35 + r() * 0.65, warm = r() < 0.2;
      col.push(b, b * (warm ? 0.85 : 0.95), b * (warm ? 0.7 : 1));
    }
    const geo = new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const pts = new THREE.Points(geo, new THREE.PointsMaterial({ size: 1.6, sizeAttenuation: false, vertexColors: true, fog: false, depthWrite: false }));
    pts.renderOrder = -9;
    pts.frustumCulled = false;
    this.group.add(pts);
    return pts;
  }

  // A banded gas giant with a ring, low in the sky away from the sun.
  makePlanet() {
    const tex = canvasTex(512, 512, (g, w) => {
      const c = w / 2, R = w * 0.27;
      g.save();
      g.translate(c, c);
      g.rotate(-0.38);
      const ring = (alpha) => {
        g.lineWidth = w * 0.035;
        for (const [k, a] of [[1.55, 0.35], [1.72, 0.55], [1.86, 0.3]]) {
          g.strokeStyle = `rgba(255,214,190,${a * alpha})`;
          g.beginPath();
          g.ellipse(0, 0, R * k, R * k * 0.24, 0, 0, Math.PI * 2);
          g.stroke();
        }
      };
      ring(1); // the far side of the ring, behind the planet
      g.save();
      g.beginPath();
      g.arc(0, 0, R, 0, Math.PI * 2);
      g.clip();
      const r = rand(3);
      for (let y = -R; y < R; y += 3) {
        const t = (y + R) / (2 * R);
        const v = 0.55 + 0.45 * Math.sin(t * 19 + Math.sin(t * 7) * 2) + (r() - 0.5) * 0.15;
        g.fillStyle = `rgb(${140 + v * 90}, ${80 + v * 60}, ${120 + v * 50})`;
        g.fillRect(-R, y, 2 * R, 3.5);
      }
      // Lit from the sun's side, dark on the other.
      const shade = g.createLinearGradient(-R, -R * 0.4, R, R * 0.4);
      shade.addColorStop(0, "rgba(10,4,30,0)");
      shade.addColorStop(0.55, "rgba(10,4,30,0.35)");
      shade.addColorStop(1, "rgba(10,4,30,0.92)");
      g.fillStyle = shade;
      g.fillRect(-R, -R, 2 * R, 2 * R);
      g.restore();
      // The near half of the ring passes in front of the planet.
      g.beginPath();
      g.rect(-c, 0, w, c);
      g.clip();
      ring(1.4);
      g.restore();
    });
    const sprite = new THREE.Sprite(new THREE.SpriteMaterial({ map: tex, fog: false, depthWrite: false, transparent: true, opacity: 0.92 }));
    sprite.position.set(380, 190, -560);
    sprite.scale.setScalar(300);
    sprite.renderOrder = -8;
    this.group.add(sprite);
    return sprite;
  }

  // A sea of cloud far below: anything that falls off disappears into it. Drawn by a shader from
  // layered noise, lit from the sunset side (thinner toward the sun means a bright edge), with
  // deep violet gaps between the clouds, fading into the haze at the horizon.
  makeClouds() {
    const mat = new THREE.ShaderMaterial({
      uniforms: {
        time: { value: 0 },
        lit: { value: new THREE.Color(1.0, 0.78, 0.7) },
        shade: { value: new THREE.Color(0.34, 0.22, 0.44) },
        deep: { value: new THREE.Color(0.045, 0.025, 0.09) },
        haze: { value: SKY.horizon.clone().lerp(SKY.mid, 0.35) },
        sun: { value: new THREE.Vector2(SUN_DIR.x, SUN_DIR.z).normalize() },
      },
      vertexShader: `varying vec3 vWorld;
        void main() {
          vec4 wp = modelMatrix * vec4(position, 1.0);
          vWorld = wp.xyz;
          gl_Position = projectionMatrix * viewMatrix * wp; }`,
      fragmentShader: `uniform float time; uniform vec3 lit, shade, deep, haze; uniform vec2 sun;
        varying vec3 vWorld;
        float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
        float noise(vec2 p) {
          vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
          return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
        }
        float fbm(vec2 p) {
          float v = 0.0, a = 0.5;
          for (int i = 0; i < 5; i++) { v += a * noise(p); p = p * 2.03 + 17.1; a *= 0.5; }
          return v;
        }
        void main() {
          vec2 p = vWorld.xz * 0.028 + vec2(time * 0.006, time * 0.0025);
          float d = fbm(p);
          float cover = smoothstep(0.37, 0.63, d);
          float toward = fbm(p + sun * 0.05);
          float light = clamp((d - toward) * 7.0 + 0.5, 0.0, 1.0);
          vec3 c = mix(shade, lit, light * (0.55 + 0.45 * cover));
          c = mix(deep, c, cover);
          c = mix(c, haze, smoothstep(60.0, 520.0, distance(vWorld, cameraPosition))); // per pixel: the plane is one big quad
          gl_FragColor = vec4(c, 1.0);
          #include <tonemapping_fragment>
          #include <colorspace_fragment>
        }`,
    });
    const m = new THREE.Mesh(new THREE.PlaneGeometry(2400, 2400), mat);
    m.rotation.x = -Math.PI / 2;
    m.position.y = CLOUD_Y;
    this.group.add(m);
    return m;
  }

  // Rocky islands floating in the distance, each with a glowing crystal: depth and scale.
  makeIslands() {
    const r = rand(5);
    const rock = new THREE.MeshStandardMaterial({ color: 0x3b2c4a, roughness: 0.9, flatShading: true });
    const grass = new THREE.MeshStandardMaterial({ color: 0x3d5a58, roughness: 1, flatShading: true });
    const crystal = new THREE.MeshBasicMaterial({ color: new THREE.Color(0x63e0ff).multiplyScalar(1.6) });
    const out = [];
    for (let i = 0; i < 8; i++) {
      const g = new THREE.Group();
      const size = 2.5 + r() * 5;
      // The underside: a jagged cone of rock pointing down.
      const under = new THREE.ConeGeometry(size, size * 1.8, 7, 3);
      under.rotateX(Math.PI);
      under.translate(0, -size * 0.9, 0);
      const p = under.attributes.position;
      for (let k = 0; k < p.count; k++) {
        if (p.getY(k) > -0.01) continue;
        p.setXYZ(k, p.getX(k) * (0.75 + r() * 0.5), p.getY(k) * (0.8 + r() * 0.4), p.getZ(k) * (0.75 + r() * 0.5));
      }
      under.computeVertexNormals();
      g.add(new THREE.Mesh(under, rock));
      const top = new THREE.Mesh(new THREE.CylinderGeometry(size * 1.02, size, size * 0.18, 7), grass);
      top.position.y = size * 0.08;
      g.add(top);
      const c = new THREE.Mesh(new THREE.OctahedronGeometry(size * 0.22), crystal);
      c.scale.y = 2.2;
      c.position.set(size * 0.3, size * 0.5, -size * 0.2);
      g.add(c);
      const a = (i / 8) * Math.PI * 2 + r() * 0.5, d = 70 + r() * 90;
      g.position.set(Math.cos(a) * d, -10 + r() * 14, Math.sin(a) * d);
      g.rotation.y = r() * Math.PI;
      g.userData = { y: g.position.y, phase: r() * 6, spin: (r() - 0.5) * 0.05 };
      this.group.add(g);
      out.push(g);
    }
    return out;
  }

  // A tiny version of the sky, blurred into an environment for reflections: the sunset glow, the
  // dark sky above and the pale clouds below all show up in the saucers' metal.
  makeEnvironment(renderer) {
    const room = new THREE.Scene();
    const sky = this.sky.clone();
    sky.geometry = new THREE.SphereGeometry(50, 32, 16);
    room.add(sky);
    const panel = (w, h, color, k, pos, look) => {
      const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshBasicMaterial({ color: new THREE.Color(color).multiplyScalar(k), side: THREE.DoubleSide }));
      m.position.copy(pos);
      m.lookAt(look);
      room.add(m);
    };
    panel(14, 4, 0xffb27a, 3, SUN_DIR.clone().multiplyScalar(40), new THREE.Vector3()); // the sunset
    panel(60, 60, 0x8a5aa0, 0.6, new THREE.Vector3(0, -20, 0), new THREE.Vector3()); // clouds below
    panel(6, 6, 0x9fe8ff, 2.2, new THREE.Vector3(20, 25, 25), new THREE.Vector3()); // a cold rim
    const pmrem = new THREE.PMREMGenerator(renderer);
    const env = pmrem.fromScene(room, 0.04).texture;
    pmrem.dispose();
    sky.geometry.dispose();
    return env;
  }

  update(dt, low) {
    this.time += dt;
    const t = this.time;
    this.clouds.material.uniforms.time.value = t;
    void low;
    for (const g of this.islands) {
      g.position.y = g.userData.y + Math.sin(t * 0.25 + g.userData.phase) * 0.8;
      g.rotation.y += g.userData.spin * dt;
    }
  }
}
