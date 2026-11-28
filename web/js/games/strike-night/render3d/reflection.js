// The glossy, freshly oiled lanes mirror everything above them: the pins, the ball, the neon and
// the sign. Each frame the scene is drawn once more from a camera flipped under the lane (into a
// small picture), and the lane's material adds that picture back on top of the wood: more where
// the lane is glossy and at low angles, like real lacquer.
//
//   const refl = new PlanarReflection(renderer)
//   refl.apply(material)               a MeshStandardMaterial that should show reflections
//   refl.update(scene, camera)         before drawing the frame (things on layer 1 aren't reflected)
import * as THREE from "three";

const BIAS = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1);

export class PlanarReflection {
  constructor(renderer, { scale = 0.5 } = {}) {
    this.renderer = renderer;
    this.scale = scale;
    this.target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType });
    this.target.texture.generateMipmaps = false;
    this.cam = new THREE.PerspectiveCamera();
    this.cam.layers.set(0); // the lanes themselves (layer 1) aren't drawn into their own reflection
    this.matrix = new THREE.Matrix4();
    this.uniforms = {
      tReflect: { value: this.target.texture },
      reflectMatrix: { value: this.matrix },
      reflectStrength: { value: 1 },
    };
    this.enabled = true;
    this.size = new THREE.Vector2();
    this._v = { p: new THREE.Vector3(), look: new THREE.Vector3(), clip: new THREE.Vector4(), q: new THREE.Vector4(), plane: new THREE.Plane() };
  }

  setEnabled(on) {
    this.enabled = on;
    this.uniforms.reflectStrength.value = on ? 1 : 0;
  }

  // Teaches a standard material to add the reflection (keeps everything else it does).
  apply(material, strength = 1) {
    const u = this.uniforms;
    material.onBeforeCompile = (shader) => {
      shader.uniforms.tReflect = u.tReflect;
      shader.uniforms.reflectMatrix = u.reflectMatrix;
      shader.uniforms.reflectStrength = u.reflectStrength;
      shader.uniforms.surfaceStrength = { value: strength };
      shader.vertexShader = shader.vertexShader
        .replace("#include <common>", "#include <common>\nuniform mat4 reflectMatrix;\nvarying vec4 vReflectUv;")
        .replace("#include <project_vertex>", "#include <project_vertex>\nvReflectUv = reflectMatrix * (modelMatrix * vec4(transformed, 1.0));");
      shader.fragmentShader = shader.fragmentShader
        .replace("#include <common>", "#include <common>\nuniform sampler2D tReflect;\nuniform float reflectStrength;\nuniform float surfaceStrength;\nvarying vec4 vReflectUv;")
        .replace("#include <opaque_fragment>", `
          vec3 reflCol = texture2DProj(tReflect, vReflectUv).rgb;
          float facing = saturate(dot(normal, normalize(vViewPosition)));
          float fresnel = 0.05 + 0.95 * pow(1.0 - facing, 5.0);
          float gloss = pow(1.0 - roughnessFactor, 3.0);
          outgoingLight += reflCol * fresnel * gloss * reflectStrength * surfaceStrength;
          #include <opaque_fragment>`);
    };
    material.customProgramCacheKey = () => "planar-reflection";
    material.needsUpdate = true;
  }

  // Draws the mirrored view of the scene for this frame's camera (the mirror is the plane y = 0).
  update(scene, camera) {
    if (!this.enabled) return;
    const r = this.renderer, v = this._v;
    r.getDrawingBufferSize(this.size);
    const w = Math.max(4, Math.round(this.size.x * this.scale)), h = Math.max(4, Math.round(this.size.y * this.scale));
    if (this.target.width !== w || this.target.height !== h) this.target.setSize(w, h);

    camera.updateMatrixWorld();
    const cam = this.cam;
    // The camera's position and where it looks, both flipped under the lane.
    v.p.setFromMatrixPosition(camera.matrixWorld);
    if (v.p.y <= 0.001) return;
    v.look.set(0, 0, -1).applyQuaternion(camera.getWorldQuaternion(new THREE.Quaternion())).add(v.p);
    cam.position.set(v.p.x, -v.p.y, v.p.z);
    cam.up.set(0, 1, 0).applyQuaternion(camera.quaternion);
    cam.up.y = -cam.up.y;
    cam.lookAt(v.look.x, -v.look.y, v.look.z);
    cam.far = camera.far;
    cam.near = camera.near;
    cam.updateMatrixWorld();
    cam.projectionMatrix.copy(camera.projectionMatrix);
    this.matrix.copy(BIAS).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);

    // Clip everything below the lane, so nothing under it shows up in the mirror (an oblique near
    // plane, as in three.js's Reflector).
    v.plane.set(new THREE.Vector3(0, 1, 0), 0).applyMatrix4(cam.matrixWorldInverse);
    v.clip.set(v.plane.normal.x, v.plane.normal.y, v.plane.normal.z, v.plane.constant);
    const e = cam.projectionMatrix.elements;
    v.q.set((Math.sign(v.clip.x) + e[8]) / e[0], (Math.sign(v.clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
    v.clip.multiplyScalar(2 / v.clip.dot(v.q));
    e[2] = v.clip.x;
    e[6] = v.clip.y;
    e[10] = v.clip.z + 1;
    e[14] = v.clip.w;

    const before = r.getRenderTarget();
    const shadows = r.shadowMap.autoUpdate;
    r.shadowMap.autoUpdate = false;
    r.setRenderTarget(this.target);
    r.clear();
    r.render(scene, cam);
    r.setRenderTarget(before);
    r.shadowMap.autoUpdate = shadows;
  }

  dispose() {
    this.target.dispose();
  }
}
