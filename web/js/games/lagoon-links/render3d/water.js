// Water: the lagoon round the island and the pools on the holes. One shader for both: small waves
// (two layers of scrolling noise) that catch the sun and mirror the sky at a glancing angle. The
// lagoon also knows how deep it is everywhere (from a little map of the sea floor), so it's clear
// turquoise over the sand, deep blue further out, with foam breathing along the beach.
import * as THREE from "three";
import { SKY, SUN_DIR } from "./look.js";

const NOISE = `
  float hash(vec2 p) { return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
  float noise(vec2 p) {
    vec2 i = floor(p), f = fract(p), u = f * f * (3.0 - 2.0 * f);
    return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), u.x), mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), u.x), u.y);
  }
  float waves(vec2 p, float t) {
    return noise(p * 0.9 + vec2(t * 0.35, t * 0.2)) * 0.6 + noise(p * 2.3 - vec2(t * 0.5, -t * 0.3)) * 0.3 + noise(p * 5.1 + vec2(-t * 0.8, t * 0.6)) * 0.12;
  }`;

// depth: { texture, rect: [x0, z0, width, depth] } for the lagoon; none for a pool.
export function waterMaterial({ depth = null, scale = 1 } = {}) {
  const fog = new THREE.Color(SKY.fog);
  return new THREE.ShaderMaterial({
    defines: depth ? { LAGOON: 1 } : {},
    fog: false,
    uniforms: {
      time: { value: 0 },
      depthMap: { value: depth?.texture ?? null },
      rect: { value: new THREE.Vector4(...(depth?.rect ?? [0, 0, 1, 1])) },
      shallow: { value: new THREE.Color(depth ? 0x37c8c4 : 0x3cc6d6) },
      deep: { value: new THREE.Color(depth ? 0x0d5c98 : 0x1d8fb3) },
      sand: { value: new THREE.Color(0xdcc690) },
      sky: { value: SKY.mid.clone().lerp(SKY.horizon, 0.5) },
      sun: { value: SUN_DIR },
      fogColor: { value: fog },
      fogRange: { value: new THREE.Vector2(120, 650) },
      scale: { value: scale },
    },
    vertexShader: `varying vec3 vWorld;
      void main() {
        vec4 wp = modelMatrix * vec4(position, 1.0);
        vWorld = wp.xyz;
        gl_Position = projectionMatrix * viewMatrix * wp; }`,
    fragmentShader: `uniform float time, scale; uniform sampler2D depthMap; uniform vec4 rect;
      uniform vec3 shallow, deep, sand, sky, sun, fogColor; uniform vec2 fogRange;
      varying vec3 vWorld;
      ${NOISE}
      void main() {
        vec2 p = vWorld.xz * scale;
        float e = 0.08;
        float h0 = waves(p, time), hx = waves(p + vec2(e, 0.0), time), hz = waves(p + vec2(0.0, e), time);
        vec3 n = normalize(vec3((h0 - hx) / e * 0.22, 1.0, (h0 - hz) / e * 0.22));
        vec3 toEye = cameraPosition - vWorld;
        float dist = length(toEye);
        vec3 v = toEye / dist;
        float fres = pow(1.0 - max(dot(n, v), 0.0), 4.0);
        #ifdef LAGOON
          vec2 uv = (vWorld.xz - rect.xy) / rect.zw;
          float depth = 4.0;
          if (uv.x > 0.0 && uv.y > 0.0 && uv.x < 1.0 && uv.y < 1.0) depth = texture2D(depthMap, uv).r * 4.0;
          vec3 water = mix(shallow, deep, smoothstep(0.3, 3.2, depth));
          water = mix(sand * 0.92, water, smoothstep(0.0, 0.55, depth)); // sand showing through the shallows
        #else
          float depth = 1.0;
          vec3 water = mix(shallow, deep, 0.35 + 0.3 * h0);
        #endif
        vec3 c = mix(water, sky, clamp(fres * 0.75 + 0.06, 0.0, 1.0));
        vec3 r = reflect(-v, n);
        float s = max(dot(r, sun), 0.0);
        c += vec3(1.0, 0.96, 0.86) * (pow(s, 220.0) * 3.0 + pow(s, 24.0) * 0.12);
        // Little bright crests.
        c += vec3(0.9, 1.0, 1.0) * smoothstep(0.78, 0.9, h0) * 0.12;
        #ifdef LAGOON
          float swash = 0.1 * sin(time * 0.9 + vWorld.x * 0.21 + vWorld.z * 0.17);
          float foam = smoothstep(0.32, 0.02, depth + swash) * (0.55 + 0.45 * noise(vWorld.xz * 2.6 + time * 0.3));
          foam += smoothstep(0.62, 0.5, depth + swash * 1.6) * smoothstep(0.4, 0.5, depth + swash * 1.6) * 0.5 * noise(vWorld.xz * 1.7 - time * 0.2);
          c = mix(c, vec3(0.97, 0.99, 1.0), clamp(foam, 0.0, 1.0) * 0.85);
        #endif
        c = mix(c, fogColor, smoothstep(fogRange.x, fogRange.y, dist));
        gl_FragColor = vec4(c, 1.0);
        #include <tonemapping_fragment>
        #include <colorspace_fragment>
      }`,
  });
}
