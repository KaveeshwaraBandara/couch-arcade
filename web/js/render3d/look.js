// Time of day and weather: the sky, the sun, fog, how bright everything is, and the city lights.
// Golden-hour sunset, a clear day, or night; dry or raining.
import * as THREE from "three";
import { Sky } from "three/addons/objects/Sky.js";

export const TIMES = ["sunset", "day", "night"];
export const WEATHERS = ["clear", "rain"];

// Each time of day: sun height and direction (degrees), sun colour and strength, and the rest.
const PRESETS = {
  sunset: { elevation: 4.5, azimuth: 200, sun: 0xffb070, sunI: 3.4, hemi: 0.55, exposure: 0.5, fog: 0xe0a27a, fogD: 0.0011, env: "sunset", envI: 0.9, turbidity: 6, rayleigh: 2.2, bloom: 0.22, threshold: 0.92 },
  day: { elevation: 38, azimuth: 150, sun: 0xfff1de, sunI: 3.0, hemi: 0.7, exposure: 0.42, fog: 0xbcd0e6, fogD: 0.0008, env: null, envI: 0.7, turbidity: 3, rayleigh: 1.2, bloom: 0.12, threshold: 0.95 },
  night: { elevation: -6, azimuth: 200, sun: 0x8fa6d8, sunI: 0.25, hemi: 0.12, exposure: 0.85, fog: 0x070a12, fogD: 0.0022, env: "night", envI: 0.35, turbidity: 2, rayleigh: 0.2, bloom: 0.75, threshold: 0.75 },
};

export class Look {
  constructor(engine) {
    this.engine = engine;
    const scene = engine.scene;
    this.sky = new Sky();
    this.sky.scale.setScalar(4500);
    scene.add(this.sky);
    this.sunDir = new THREE.Vector3(0, 1, 0);
    this.sun = new THREE.DirectionalLight(0xffc58a, 3.2);
    this.sun.castShadow = true;
    this.sun.shadow.mapSize.set(2048, 2048);
    Object.assign(this.sun.shadow.camera, { left: -50, right: 50, top: 50, bottom: -50, near: 1, far: 420 });
    this.sun.shadow.bias = -0.0004;
    this.sun.shadow.normalBias = 0.02;
    scene.add(this.sun, this.sun.target);
    this.hemi = new THREE.HemisphereLight(0x9db8ff, 0x3a4a2a, 0.6);
    scene.add(this.hemi);
    this.hdr = {}; // sky photos turned into lighting, once loaded: { sunset, night }
    this.skyEnv = null;
    this.time = "sunset";
    this.rain = false;
    this.onChange = [];
  }

  get night() { return this.time === "night"; }

  // A sky photo has loaded: light the world with it.
  setSkyPhoto(name, equirect) {
    this.hdr[name] = this.engine.pmrem.fromEquirectangular(equirect).texture;
    this.apply();
  }

  set({ time = this.time, rain = this.rain } = {}) {
    this.time = PRESETS[time] ? time : "sunset";
    this.rain = !!rain;
    this.apply();
  }

  apply() {
    const p = PRESETS[this.time], rain = this.rain, night = this.night;
    const { scene, renderer } = this.engine;
    const u = this.sky.material.uniforms;
    u.turbidity.value = rain ? 14 : p.turbidity;
    u.rayleigh.value = rain ? 0.6 : p.rayleigh;
    u.mieCoefficient.value = rain ? 0.02 : 0.006;
    u.mieDirectionalG.value = 0.82;
    this.sunDir.setFromSphericalCoords(1, THREE.MathUtils.degToRad(90 - p.elevation), THREE.MathUtils.degToRad(p.azimuth));
    u.sunPosition.value.copy(this.sunDir);
    this.sun.color.set(p.sun);
    this.sun.intensity = rain ? p.sunI * 0.33 : p.sunI;
    this.hemi.intensity = rain && !night ? 0.7 : p.hemi;
    renderer.toneMappingExposure = rain && !night ? 0.5 : p.exposure;
    scene.environment = this.hdr[p.env] ?? this.proceduralEnv();
    scene.environmentIntensity = rain ? p.envI * 0.7 : p.envI;
    this.sky.visible = !night;
    scene.background = night ? new THREE.Color(0x05070d) : null;
    scene.fog = new THREE.FogExp2(rain ? (night ? 0x0a0d14 : 0x8d949c) : p.fog, rain ? p.fogD * 3 : p.fogD);
    this.engine.setBloom(p.bloom + (rain && night ? 0.1 : 0), p.threshold);
    for (const fn of this.onChange) fn(this);
  }

  // Until a sky photo arrives, light the world from the sky the code draws.
  proceduralEnv() {
    const s = new THREE.Scene();
    const copy = new Sky();
    copy.scale.setScalar(1000);
    copy.material.uniforms = THREE.UniformsUtils.clone(this.sky.material.uniforms);
    s.add(copy);
    this.skyEnv?.dispose();
    this.skyEnv = this.engine.pmrem.fromScene(s, 0, 0.1, 1500);
    return this.skyEnv.texture;
  }

  // The sun's shadows only cover a box around one point: keep it on the action.
  follow(x, y, z) {
    this.sun.position.set(x, y, z).addScaledVector(this.sunDir.y > 0.05 ? this.sunDir : new THREE.Vector3(0.3, 1, 0.2).normalize(), 160);
    this.sun.target.position.set(x, y, z);
  }
}
