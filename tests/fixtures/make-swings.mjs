// Makes tests/fixtures/swings.json: sensor traces for testing swing detection.
//
//   node tests/fixtures/make-swings.mjs
//
// These are SYNTHETIC, not recorded on a phone: the phone is modelled as a weight at the end of
// a 0.7 m arm swinging like a pendulum from behind the body to the release point, sampled at
// 60 Hz with sensor noise. Acceleration is what devicemotion's `acceleration` reports (gravity
// removed): tangential r·θ'' plus centripetal r·θ'². rotationRate gamma models the wrist turning
// in the last 300 ms. Replace or add real recordings when you have them (same format).
import { writeFileSync } from "node:fs";

function rng(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), a | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296 - 0.5;
  };
}

// peakSpeed: the arm's top angular speed (rad/s). twistDegPerSec: wrist turn rate at the end.
function swing({ peakSpeed, swingMs = 700, twistDegPerSec = 0, seed = 1, holdBeforeMs = 150 }) {
  const noise = rng(seed);
  const r = 0.7;
  const samples = [];
  const dt = 1000 / 60;
  for (let t = 0; t <= holdBeforeMs + swingMs; t += dt) {
    const s = Math.max(0, (t - holdBeforeMs) / swingMs); // 0 → 1 through the swing
    // Angular speed rises like a half sine: slow at the back, fastest at the bottom (release).
    const w = peakSpeed * Math.sin((Math.PI / 2) * s);
    const wDot = (peakSpeed * (Math.PI / 2) * Math.cos((Math.PI / 2) * s)) / (swingMs / 1000);
    const tangential = s > 0 ? r * wDot : 0;
    const centripetal = r * w * w;
    const twisting = t > holdBeforeMs + swingMs - 300 ? twistDegPerSec : 0;
    samples.push({
      t: Math.round(t * 10) / 10,
      a: [noise() * 0.6, tangential + noise() * 0.6, centripetal + noise() * 0.6].map((v) => Math.round(v * 100) / 100),
      r: [noise() * 8, noise() * 8, twisting + noise() * 8].map((v) => Math.round(v * 10) / 10),
    });
  }
  return { releaseAt: holdBeforeMs + swingMs, samples };
}

// The phone held still on the pad and then let go (no swing at all).
function still(seed = 9) {
  const noise = rng(seed);
  const samples = [];
  for (let t = 0; t <= 600; t += 1000 / 60) samples.push({ t: Math.round(t * 10) / 10, a: [noise() * 0.5, noise() * 0.5, noise() * 0.5], r: [noise() * 5, noise() * 5, noise() * 5] });
  return { releaseAt: 600, samples };
}

const fixtures = {
  note: "Synthetic traces from a pendulum model of an arm swing (see make-swings.mjs), not recordings from a real phone.",
  gentle: swing({ peakSpeed: 3.2, seed: 1 }),
  medium: swing({ peakSpeed: 4.6, seed: 2 }),
  hard: swing({ peakSpeed: 6.2, seed: 3 }),
  hardHookRight: swing({ peakSpeed: 6, twistDegPerSec: 170, seed: 4 }),
  hardHookLeft: swing({ peakSpeed: 6, twistDegPerSec: -170, seed: 5 }),
  still: still(),
};
writeFileSync(new URL("./swings.json", import.meta.url), JSON.stringify(fixtures));
console.log("wrote tests/fixtures/swings.json");
