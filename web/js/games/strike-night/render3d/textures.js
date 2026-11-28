// Every picture in the bowling alley is drawn here in code: maple and pine lane boards, the lane
// markings, the balls' swirled resin, the pins' neck stripes, the glow-in-the-dark carpet and the
// art on the masking unit. Nothing to download and nothing to license.
import * as THREE from "three";
import { rand } from "../../../render3d/util.js";

let maxAniso = 8;
export const setAniso = (n) => { maxAniso = n; };

function canvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return [c, c.getContext("2d")];
}

function texture(c, { repeat = false, srgb = true } = {}) {
  const t = new THREE.CanvasTexture(c);
  if (srgb) t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = maxAniso;
  if (repeat) t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

// ---------- Lane boards ----------
// 39 boards across (a real lane), with long grain streaks. Tiles along the lane, so it can be
// sharp without being huge. Returns { map, rough }: colour and a roughness map (the grain and the
// joins between boards hold a little less oil, so they shine a little less).
export function laneBoards(seed = 7, { boards = 39, w = 512, h = 2048 } = {}) {
  const r = rand(seed);
  const [c, g] = canvas(w, h);
  const [rc, rg] = canvas(w, h);
  rg.fillStyle = "rgb(40,40,40)";
  rg.fillRect(0, 0, w, h);
  const bw = w / boards;
  for (let b = 0; b < boards; b++) {
    const x0 = Math.round(b * bw), x1 = Math.round((b + 1) * bw);
    // Each board is a slightly different piece of maple: pale honey with a touch of pink or gold.
    const l = 0.9 + r() * 0.16, warm = r();
    const base = [Math.round(232 * l), Math.round((196 + warm * 14) * l), Math.round((146 + warm * 10) * l)];
    g.fillStyle = `rgb(${base})`;
    g.fillRect(x0, 0, x1 - x0, h);
    // Grain: long, gently wavy streaks running down the board.
    const streaks = 7 + Math.floor(r() * 6);
    for (let s = 0; s < streaks; s++) {
      const x = x0 + r() * (x1 - x0), amp = 0.3 + r() * 1.4, freq = 0.002 + r() * 0.006, ph = r() * 6.28;
      const dark = 0.82 + r() * 0.12, width = 0.4 + r() * 1.1;
      g.strokeStyle = `rgba(${Math.round(base[0] * dark * 0.86)},${Math.round(base[1] * dark * 0.8)},${Math.round(base[2] * dark * 0.72)},${0.18 + r() * 0.3})`;
      g.lineWidth = width;
      g.beginPath();
      for (let y = 0; y <= h; y += 16) {
        const xx = Math.min(x1 - 0.5, Math.max(x0 + 0.5, x + Math.sin(y * freq + ph) * amp));
        if (y === 0) g.moveTo(xx, y); else g.lineTo(xx, y);
      }
      g.stroke();
      rg.strokeStyle = "rgba(120,120,120,0.35)";
      rg.lineWidth = width;
      rg.stroke();
    }
    // A few short darker flecks (mineral streaks) here and there.
    for (let k = 0; k < 3; k++) {
      if (r() < 0.5) continue;
      const y = r() * h, len = 30 + r() * 140;
      g.fillStyle = `rgba(120,80,40,${0.06 + r() * 0.1})`;
      g.fillRect(x0 + r() * (x1 - x0 - 3), y, 1 + r() * 2, len);
    }
    // The join between boards: a hair-thin darker line.
    g.fillStyle = "rgba(90,60,30,0.45)";
    g.fillRect(x0, 0, 1, h);
    rg.fillStyle = "rgba(150,150,150,0.8)";
    rg.fillRect(x0, 0, 1, h);
  }
  // Board ends: real boards are joined end to end every few metres, staggered.
  for (let b = 0; b < boards; b++) {
    const y = Math.round(r() * h);
    g.fillStyle = "rgba(90,60,30,0.35)";
    g.fillRect(Math.round(b * bw), y, Math.round(bw), 1);
  }
  return { map: texture(c, { repeat: true }), rough: texture(rc, { repeat: true, srgb: false }) };
}

// ---------- Lane markings ----------
// The dots and arrows bowlers aim with, and the foul line: one transparent picture laid over the
// first 5 m of the lane. Board numbers count from the right edge (boards 1…39), like on a real lane.
export const MARK_LENGTH = 5.2; // metres of lane the picture covers, from the foul line
export function laneMarkings(laneWidth) {
  const W = 512, H = Math.round((512 * MARK_LENGTH) / laneWidth);
  const [c, g] = canvas(W, H);
  const pxPerM = W / laneWidth;
  const boardX = (board) => W - (board - 0.5) * (W / 39); // centre of a board, counted from the right
  const yAt = (m) => H - m * pxPerM; // the foul line is at the bottom of the picture
  // The foul line: a dark strip with a thin red edge.
  g.fillStyle = "#151018";
  g.fillRect(0, yAt(0.012), W, 0.012 * pxPerM);
  g.fillStyle = "#c8203c";
  g.fillRect(0, yAt(0.016), W, 0.004 * pxPerM);
  // Guide dots 2.13 m (7 ft) down the lane.
  g.fillStyle = "#2a1a12";
  for (const b of [3, 5, 8, 11, 14, 26, 29, 32, 35, 37]) {
    g.beginPath();
    g.arc(boardX(b), yAt(2.13), 0.011 * pxPerM, 0, Math.PI * 2);
    g.fill();
  }
  // The arrows ("range finders"), a V pointing at the pins: the middle one is farthest away.
  for (const b of [5, 10, 15, 20, 25, 30, 35]) {
    const tip = 4.57 + (3 - Math.abs((b - 20) / 5)) * 0.1;
    const x = boardX(b), half = 0.022 * pxPerM, len = 0.15 * pxPerM;
    g.fillStyle = "#3a1f14";
    g.beginPath();
    g.moveTo(x, yAt(tip));
    g.lineTo(x + half, yAt(tip) + len);
    g.lineTo(x - half, yAt(tip) + len);
    g.closePath();
    g.fill();
    g.fillStyle = "rgba(255,120,60,0.16)"; // a warm inlay that catches the light
    g.beginPath();
    g.moveTo(x, yAt(tip) + len * 0.25);
    g.lineTo(x + half * 0.55, yAt(tip) + len * 0.9);
    g.lineTo(x - half * 0.55, yAt(tip) + len * 0.9);
    g.closePath();
    g.fill();
  }
  const t = texture(c);
  return t;
}

// The ten spots on the pin deck where the pins stand (a thin ring each).
export function deckSpots() {
  const [c, g] = canvas(64, 64);
  g.strokeStyle = "rgba(60,30,20,0.55)";
  g.lineWidth = 5;
  g.beginPath();
  g.arc(32, 32, 24, 0, Math.PI * 2);
  g.stroke();
  return texture(c);
}

// ---------- Pins ----------
// White, with the two red stripes round the neck. The picture wraps round the pin; its height is
// the pin's height (0 = base, 1 = top), so the stripes land exactly on the neck.
export function pinSkin(pinHeight) {
  const [c, g] = canvas(64, 512);
  g.fillStyle = "#f6f4ef";
  g.fillRect(0, 0, 64, 512);
  const y = (cm) => 512 - (cm / pinHeight) * 512;
  g.fillStyle = "#c81d33";
  for (const [a, b] of [[23.4, 24.6], [25.6, 26.8]]) g.fillRect(0, y(b), 64, y(a) - y(b));
  // A faint scuff band low on the belly, where pins knock into each other.
  const grd = g.createLinearGradient(0, y(13), 0, y(7));
  grd.addColorStop(0, "rgba(120,110,100,0)");
  grd.addColorStop(0.5, "rgba(120,110,100,0.07)");
  grd.addColorStop(1, "rgba(120,110,100,0)");
  g.fillStyle = grd;
  g.fillRect(0, y(13), 64, y(7) - y(13));
  return texture(c);
}

// ---------- Balls ----------
// Swirled resin in the bowler's colour, with three finger holes. Drawn once per colour (cached).
const ballCache = new Map();
export function ballSkin(hex) {
  if (ballCache.has(hex)) return ballCache.get(hex);
  const W = 512, H = 256;
  const [c, g] = canvas(W, H);
  const img = g.createImageData(W, H);
  const col = new THREE.Color(hex);
  const dark = col.clone().multiplyScalar(0.32);
  const mid = col.clone().multiplyScalar(0.85);
  const light = col.clone().lerp(new THREE.Color("#ffffff"), 0.45);
  const seed = parseInt(hex.slice(1), 16) || 1;
  const noise = valueNoise(seed);
  const tmp = new THREE.Color();
  for (let y = 0; y < H; y++) {
    const lat = (y / H) * Math.PI;
    for (let x = 0; x < W; x++) {
      // Sample noise on the sphere itself, so the swirl has no seam and no pinching at the poles.
      const lon = (x / W) * Math.PI * 2;
      const px = Math.sin(lat) * Math.cos(lon) * 2.2, py = Math.cos(lat) * 2.2, pz = Math.sin(lat) * Math.sin(lon) * 2.2;
      const wx = fbm(noise, px + 3.1, py, pz) * 2.4, wy = fbm(noise, px, py + 5.2, pz) * 2.4;
      const v = fbm(noise, px + wx, py + wy, pz + wx * 0.5);
      const band = 0.5 + 0.5 * Math.sin(v * 9 + wx * 2);
      tmp.copy(dark).lerp(mid, smooth(0.25, 0.65, band)).lerp(light, smooth(0.82, 0.98, band) * 0.85);
      const i = (y * W + x) * 4;
      img.data[i] = tmp.r * 255;
      img.data[i + 1] = tmp.g * 255;
      img.data[i + 2] = tmp.b * 255;
      img.data[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
  // Pearl flecks.
  const r = rand(seed);
  for (let k = 0; k < 220; k++) {
    g.fillStyle = `rgba(255,255,255,${0.05 + r() * 0.12})`;
    g.fillRect(r() * W, r() * H, 1, 1);
  }
  // Finger holes near the top: a thumb hole and two finger holes (equirectangular, so near the
  // pole they're drawn wider).
  const hole = (u, v, rx, ry) => {
    const x = u * W, y = v * H;
    const grd = g.createRadialGradient(x, y, 0, x, y, rx);
    grd.addColorStop(0, "#050505");
    grd.addColorStop(0.72, "#0b0b0b");
    grd.addColorStop(0.86, "rgba(40,40,40,0.9)");
    grd.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = grd;
    g.save();
    g.translate(x, y);
    g.scale(1, ry / rx);
    g.beginPath();
    g.arc(0, 0, rx, 0, Math.PI * 2);
    g.restore();
    g.fill();
  };
  hole(0.25, 0.3, 13, 10);
  hole(0.215, 0.17, 12, 7);
  hole(0.285, 0.17, 12, 7);
  const t = texture(c);
  ballCache.set(hex, t);
  return t;
}

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

// Smooth 3D value noise (seeded) and a few octaves of it.
function valueNoise(seed) {
  const r = rand(seed);
  const perm = new Uint8Array(512), vals = new Float32Array(256);
  for (let i = 0; i < 256; i++) { perm[i] = i; vals[i] = r(); }
  for (let i = 255; i > 0; i--) { const j = Math.floor(r() * (i + 1)); [perm[i], perm[j]] = [perm[j], perm[i]]; }
  for (let i = 0; i < 256; i++) perm[i + 256] = perm[i];
  const f = (t) => t * t * (3 - 2 * t);
  const at = (x, y, z) => vals[perm[perm[perm[x & 255] + (y & 255)] + (z & 255)]];
  return (x, y, z) => {
    const xi = Math.floor(x), yi = Math.floor(y), zi = Math.floor(z);
    const xf = f(x - xi), yf = f(y - yi), zf = f(z - zi);
    const l = (a, b, t) => a + (b - a) * t;
    return l(
      l(l(at(xi, yi, zi), at(xi + 1, yi, zi), xf), l(at(xi, yi + 1, zi), at(xi + 1, yi + 1, zi), xf), yf),
      l(l(at(xi, yi, zi + 1), at(xi + 1, yi, zi + 1), xf), l(at(xi, yi + 1, zi + 1), at(xi + 1, yi + 1, zi + 1), xf), yf),
      zf,
    );
  };
}
function fbm(n, x, y, z) {
  let s = 0, a = 0.5, f = 1;
  for (let i = 0; i < 4; i++) { s += a * n(x * f, y * f, z * f); a *= 0.5; f *= 2.03; }
  return s;
}

// ---------- Glow-in-the-dark carpet ----------
// Dark navy with confetti shapes that glow under the black lights (used as the emissive map).
export function cosmicCarpet(seed = 3) {
  const S = 1024;
  const [c, g] = canvas(S, S);
  const [ec, eg] = canvas(S, S);
  g.fillStyle = "#0d0b1e";
  g.fillRect(0, 0, S, S);
  eg.fillStyle = "#000";
  eg.fillRect(0, 0, S, S);
  const r = rand(seed);
  const colors = ["#ff3fa4", "#3ff0ff", "#ffe14a", "#8a5bff", "#58ff8a"];
  // Wrap shapes round the edges so the carpet tiles without seams.
  const wrapped = (x, y, draw) => { for (const dx of [-S, 0, S]) for (const dy of [-S, 0, S]) draw(x + dx, y + dy); };
  for (let i = 0; i < 260; i++) {
    const x = r() * S, y = r() * S, col = colors[Math.floor(r() * colors.length)], kind = r(), size = 8 + r() * 26, rot = r() * 6.28;
    for (const ctx of [g, eg]) {
      ctx.strokeStyle = ctx.fillStyle = ctx === g ? shade(col, 0.35) : col;
      ctx.lineWidth = 3 + r() * 2;
      wrapped(x, y, (px, py) => {
        ctx.save();
        ctx.translate(px, py);
        ctx.rotate(rot);
        ctx.beginPath();
        if (kind < 0.3) { ctx.arc(0, 0, size * 0.5, 0, Math.PI * 2); ctx.stroke(); }
        else if (kind < 0.55) { ctx.moveTo(-size * 0.6, size * 0.4); ctx.lineTo(0, -size * 0.6); ctx.lineTo(size * 0.6, size * 0.4); ctx.closePath(); ctx.stroke(); }
        else if (kind < 0.8) { ctx.moveTo(-size, 0); for (let k = 1; k <= 6; k++) ctx.lineTo(-size + (k * size) / 3, (k % 2 ? -1 : 1) * size * 0.3); ctx.stroke(); }
        else { ctx.arc(0, 0, size * 0.18, 0, Math.PI * 2); ctx.fill(); }
        ctx.restore();
      });
    }
  }
  return { map: texture(c, { repeat: true }), glow: texture(ec, { repeat: true }) };
}

function shade(hex, k) {
  const c = new THREE.Color(hex).multiplyScalar(k);
  return `#${c.getHexString()}`;
}

// ---------- The masking unit ----------
// The wide panel that hides the pinsetters: a night sky in black-light colours, neon waves, the
// STRIKE NIGHT sign over our lane and a lane number over each lane. Returns { map, glow }.
export function maskingArt(lanes, pitch, width, height) {
  const W = 4096, H = Math.round((W * height) / width);
  const [c, g] = canvas(W, H);
  const [ec, eg] = canvas(W, H);
  const r = rand(11);
  const sky = g.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#0a0620");
  sky.addColorStop(1, "#1a0b33");
  g.fillStyle = sky;
  g.fillRect(0, 0, W, H);
  eg.fillStyle = "#000";
  eg.fillRect(0, 0, W, H);
  // Nebula clouds.
  for (let i = 0; i < 40; i++) {
    const x = r() * W, y = r() * H, rad = 80 + r() * 260;
    const hue = [300, 190, 265][i % 3];
    for (const [ctx, a] of [[g, 0.16], [eg, 0.08]]) {
      const grd = ctx.createRadialGradient(x, y, 0, x, y, rad);
      grd.addColorStop(0, `hsla(${hue},90%,60%,${a})`);
      grd.addColorStop(1, `hsla(${hue},90%,60%,0)`);
      ctx.fillStyle = grd;
      ctx.fillRect(x - rad, y - rad, rad * 2, rad * 2);
    }
  }
  // Stars.
  for (let i = 0; i < 500; i++) {
    const x = r() * W, y = r() * H, s = r() < 0.08 ? 2.5 : 1.2;
    for (const ctx of [g, eg]) {
      ctx.fillStyle = `rgba(255,255,255,${0.4 + r() * 0.6})`;
      ctx.fillRect(x, y, s, s);
    }
  }
  const xOf = (m) => ((m + width / 2) / width) * W; // metres across → pixels
  // Neon waves along the bottom edge, and a thin tube along the top.
  const tube = (ctx, color, pts, wdt) => {
    ctx.lineCap = ctx.lineJoin = "round";
    for (const [lw, a] of [[wdt * 5, 0.12], [wdt * 2.2, 0.35], [wdt, 1]]) {
      ctx.strokeStyle = color;
      ctx.globalAlpha = a;
      ctx.lineWidth = lw;
      ctx.beginPath();
      pts.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
      ctx.stroke();
    }
    ctx.globalAlpha = 1;
  };
  for (const [color, base, amp, ph] of [["#ff3fa4", H * 0.86, H * 0.05, 0], ["#3ff0ff", H * 0.92, H * 0.03, 2]]) {
    const pts = [];
    for (let x = 0; x <= W; x += 24) pts.push([x, base + Math.sin(x / 140 + ph) * amp]);
    tube(g, color, pts, 5);
    tube(eg, color, pts, 5);
  }
  tube(g, "#8a5bff", [[0, H * 0.04], [W, H * 0.04]], 4);
  tube(eg, "#8a5bff", [[0, H * 0.04], [W, H * 0.04]], 4);
  // Lane numbers, in a rounded box over each lane.
  g.textAlign = eg.textAlign = "center";
  g.textBaseline = eg.textBaseline = "middle";
  for (const lane of lanes) {
    const x = xOf(lane * pitch), y = H * 0.2;
    const n = String(lane + 7).padStart(2, "0"); // we're lane 07 of a bigger centre
    for (const ctx of [g, eg]) {
      ctx.strokeStyle = "#ffe14a";
      ctx.lineWidth = 5;
      roundRect(ctx, x - 70, y - 48, 140, 96, 18);
      ctx.stroke();
      ctx.fillStyle = "#ffe14a";
      ctx.font = "800 72px 'Bricolage Grotesque', 'Segoe UI', sans-serif";
      ctx.fillText(n, x, y + 4);
    }
  }
  // The sign over our lane (and a smaller one over every other lane).
  for (const lane of lanes) {
    const x = xOf(lane * pitch), main = lane === 0;
    const size = main ? 150 : 76, y = H * (main ? 0.55 : 0.52);
    for (const ctx of [g, eg]) {
      ctx.font = `800 ${size}px 'Bricolage Grotesque', 'Segoe UI', sans-serif`;
      ctx.lineWidth = main ? 7 : 4;
      ctx.strokeStyle = "#ff3fa4";
      ctx.shadowColor = "#ff3fa4";
      ctx.shadowBlur = ctx === eg ? 40 : 18;
      ctx.strokeText("STRIKE NIGHT", x, y);
      ctx.shadowBlur = 0;
      ctx.fillStyle = ctx === eg ? "#ffd6ec" : "#ffe9f5";
      ctx.globalAlpha = ctx === eg ? 0.9 : 1;
      ctx.fillText("STRIKE NIGHT", x, y);
      ctx.globalAlpha = 1;
    }
  }
  return { map: texture(c), glow: texture(ec) };
}

export function roundRect(ctx, x, y, w, h, rr) {
  ctx.beginPath();
  ctx.moveTo(x + rr, y);
  ctx.arcTo(x + w, y, x + w, y + h, rr);
  ctx.arcTo(x + w, y + h, x, y + h, rr);
  ctx.arcTo(x, y + h, x, y, rr);
  ctx.arcTo(x, y, x + w, y, rr);
  ctx.closePath();
}

// A dark panel with a fine brushed texture (kickbacks, capping, walls).
export function brushed(seed = 5, base = "#16142a") {
  const [c, g] = canvas(256, 256);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  const r = rand(seed);
  for (let i = 0; i < 900; i++) {
    g.fillStyle = `rgba(255,255,255,${r() * 0.035})`;
    g.fillRect(r() * 256, r() * 256, 1, 18 + r() * 60);
  }
  return texture(c, { repeat: true });
}
