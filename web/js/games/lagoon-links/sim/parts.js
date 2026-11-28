// The moving and solid things on a hole, besides its borders. Each one's position depends only on
// the hole's clock, so the host, remote screens and the computer players' look-ahead all agree.
//
//   spinner  a wooden bar turning round a post: { at, arm (half length), speed (radians/s), phase }
//   slider   a crate sliding to and fro: { from, to, size: [width, depth], period (s), phase (0..1) }
//   bumper   a springy rubber post: { at, r }
//   rock     a boulder: { at, r }
//   pipe     a pipe from one spot to another: { from, to, dir (degrees the ball leaves towards, 0 = north) }
export const SPINNER_T = 0.07; // the bar's half thickness
export const HUB_R = 0.12;

// The spinner's bar now: its two ends and how fast it turns.
export function spinnerAt(p, t) {
  const a = (p.phase ?? 0) + p.speed * t;
  const dx = Math.sin(a) * p.arm, dz = -Math.cos(a) * p.arm;
  return { ax: p.x - dx, az: p.z - dz, bx: p.x + dx, bz: p.z + dz, angle: a, omega: p.speed };
}

// The slider's middle now and its velocity. It eases in and out at each end.
export function sliderAt(p, t) {
  const w = (2 * Math.PI) / p.period;
  const s = 0.5 - 0.5 * Math.cos(w * t + (p.phase ?? 0) * 2 * Math.PI);
  const ds = 0.5 * w * Math.sin(w * t + (p.phase ?? 0) * 2 * Math.PI);
  return {
    x: p.a.x + (p.b.x - p.a.x) * s, z: p.a.z + (p.b.z - p.a.z) * s,
    vx: (p.b.x - p.a.x) * ds, vz: (p.b.z - p.a.z) * ds,
    hw: p.size[0] / 2, hd: p.size[1] / 2,
  };
}

// A pipe's exit direction as a unit vector.
export function pipeExit(p) {
  const a = ((p.dir ?? 0) * Math.PI) / 180;
  return { dx: Math.sin(a), dz: -Math.cos(a) };
}
