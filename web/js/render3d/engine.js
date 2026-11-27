// The 3D engine for one canvas: the WebGL renderer, the scene, the glow ("bloom") effect, picture
// quality, and drawing one or more views (split screen) into the canvas.
import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { UnrealBloomPass } from "three/addons/postprocessing/UnrealBloomPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";
import { setMaxAnisotropy } from "./util.js";

// Picture quality: "high" (sharp, soft shadows, glow, reflective water), "medium", "low"
// (fewer pixels, no shadows or glow) for slower laptops and TVs.
const PIXELS = { high: 1.6, medium: 1.15, low: 0.75 };

export class Engine {
  constructor(canvas) {
    this.canvas = canvas;
    const renderer = (this.renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: "high-performance" }));
    renderer.toneMapping = THREE.ACESFilmicToneMapping;
    renderer.toneMappingExposure = 0.5;
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    renderer.setScissorTest(false);
    setMaxAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
    this.scene = new THREE.Scene();
    this.pmrem = new THREE.PMREMGenerator(renderer);
    this.quality = "high";
    // The glow pass works on one full-screen view; split screen draws without it.
    this.mainCamera = new THREE.PerspectiveCamera(60, 1, 0.3, 3000);
    this.composer = new EffectComposer(renderer);
    this.renderPass = new RenderPass(this.scene, this.mainCamera);
    this.bloom = new UnrealBloomPass(new THREE.Vector2(256, 256), 0.25, 0.4, 0.92);
    this.composer.addPass(this.renderPass);
    this.composer.addPass(this.bloom);
    this.composer.addPass(new OutputPass());
    this.width = 1;
    this.height = 1;
    this.resize();
  }

  setBloom(strength, threshold) {
    this.bloom.strength = strength;
    this.bloom.threshold = threshold;
  }

  setQuality(q) {
    if (!PIXELS[q] || q === this.quality) return;
    this.quality = q;
    this.renderer.shadowMap.enabled = q !== "low";
    this.scene.traverse((o) => { if (o.material) [].concat(o.material).forEach((m) => (m.needsUpdate = true)); });
    this.width = 0; // force a resize with the new pixel ratio
    this.resize();
  }

  // Follows the size of the canvas's box on the page.
  resize() {
    const el = this.canvas.parentElement ?? this.canvas;
    const w = Math.max(1, el.clientWidth || innerWidth), h = Math.max(1, el.clientHeight || innerHeight);
    if (w === this.width && h === this.height) return;
    this.width = w;
    this.height = h;
    const ratio = Math.min(window.devicePixelRatio || 1, PIXELS[this.quality]);
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(w, h, false);
    this.composer.setPixelRatio(ratio);
    this.composer.setSize(w, h);
  }

  // Draws each view: [{ camera, x, y, w, h }] in CSS pixels from the top left.
  render(views) {
    this.resize();
    const r = this.renderer;
    if (views.length === 1 && views[0].w === this.width && this.quality !== "low") {
      const v = views[0];
      v.camera.aspect = this.width / this.height;
      v.camera.updateProjectionMatrix();
      this.renderPass.camera = v.camera;
      this.composer.render();
      return;
    }
    r.setScissorTest(true);
    for (const v of views) {
      const y = this.height - v.y - v.h; // WebGL counts from the bottom
      r.setViewport(v.x, y, v.w, v.h);
      r.setScissor(v.x, y, v.w, v.h);
      v.camera.aspect = v.w / v.h;
      v.camera.updateProjectionMatrix();
      r.render(this.scene, v.camera);
    }
    r.setScissorTest(false);
    r.setViewport(0, 0, this.width, this.height);
  }

  dispose() {
    this.pmrem.dispose();
    this.composer.dispose?.();
    this.scene.traverse((o) => {
      o.geometry?.dispose();
      for (const m of [].concat(o.material ?? [])) {
        for (const k of Object.keys(m)) if (m[k]?.isTexture) m[k].dispose();
        m.dispose();
      }
    });
    this.renderer.dispose();
    this.renderer.forceContextLoss?.();
  }
}
