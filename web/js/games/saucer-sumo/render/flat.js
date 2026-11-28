// Saucer Sumo seen from above, drawn with the plain 2D canvas: for browsers without WebGL 2 (old
// TVs and tablets). It only draws: it reads a game and never changes it.
import { COLORS, playerNumber } from "../../../sim/constants.js";
import { shakeEnabled } from "../../../render/settings.js";
import { TILES } from "../sim/arena.js";
import { TILE, SAUCER_RADIUS, RINGS } from "../constants.js";
import { Banner } from "./banner.js";

const VIEW = (RINGS + 0.6) * TILE * 2; // metres across that must fit on screen

export function createSumo2D(canvas) {
  const g = canvas.getContext("2d");
  const banner = new Banner(document.getElementById("countdown"));
  let low = false, time = 0, shake = 0;
  const sparks = [];

  function resize() {
    const box = canvas.parentElement?.getBoundingClientRect() ?? { width: innerWidth, height: innerHeight };
    const dpr = low ? 1 : Math.min(2, devicePixelRatio || 1);
    const w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    canvas.style.width = `${box.width}px`;
    canvas.style.height = `${box.height}px`;
  }

  function hex(x, z, r) {
    g.beginPath();
    for (let i = 0; i < 6; i++) {
      const a = Math.PI / 6 + (i * Math.PI) / 3; // pointy top
      g.lineTo(x + Math.cos(a) * r, z + Math.sin(a) * r);
    }
    g.closePath();
  }

  function frame(game, dt, events = []) {
    time += dt;
    resize();
    const w = canvas.width, h = canvas.height;
    for (const ev of events) {
      if (ev.kind === "bump") {
        shake = Math.min(1, shake + ev.power);
        for (let i = 0; i < (low ? 4 : 10); i++) {
          const a = Math.random() * Math.PI * 2, v = 2 + Math.random() * 5 * (0.4 + ev.power);
          sparks.push({ x: ev.x, z: ev.z, vx: Math.cos(a) * v, vz: Math.sin(a) * v, life: 0.35 + Math.random() * 0.2 });
        }
      }
    }
    shake = Math.max(0, shake - dt * 2.5);

    const bg = g.createRadialGradient(w / 2, h / 2, 0, w / 2, h / 2, Math.max(w, h) * 0.7);
    bg.addColorStop(0, "#1b1440");
    bg.addColorStop(1, "#05040f");
    g.fillStyle = bg;
    g.fillRect(0, 0, w, h);

    const scale = Math.min(w, h) / VIEW;
    const jig = shakeEnabled() ? shake * shake * 6 : 0;
    g.save();
    g.translate(w / 2 + (Math.random() - 0.5) * jig, h / 2 + (Math.random() - 0.5) * jig);
    g.scale(scale, scale);

    // Tiles: solid ones in steel blue with a cyan rim; crumbling ones flash red; gone ones vanish.
    const tiles = game.tiles ?? [];
    g.lineWidth = 0.06;
    for (const t of TILES) {
      const st = tiles[t.i] ?? 0;
      if (st === 2) continue;
      hex(t.x, t.z, TILE * 0.96);
      if (st === 1) {
        const pulse = 0.5 + 0.5 * Math.sin(time * 18);
        g.fillStyle = `rgb(${120 + pulse * 100}, ${40 + pulse * 20}, 60)`;
      } else {
        g.fillStyle = t.ring % 2 ? "#2c3360" : "#343c70";
      }
      g.fill();
      g.strokeStyle = st === 1 ? "#ff5a5a" : "#3fd2ff";
      g.globalAlpha = 0.55;
      g.stroke();
      g.globalAlpha = 1;
    }

    // Saucers: falling ones shrink away; a white ring while bracing, a streak while dashing.
    for (const s of game.saucers ?? []) {
      if (!s.alive && !s.falling) continue;
      const p = game.players?.get(s.pid);
      const color = COLORS[(p?.color ?? 0) % COLORS.length];
      const shrink = s.falling ? Math.max(0.05, 1 + s.y / 4) : 1;
      const r = SAUCER_RADIUS * shrink;
      g.globalAlpha = s.falling ? Math.max(0, shrink) : 1;
      if (s.dashT > 0) {
        g.strokeStyle = color;
        g.lineWidth = r * 0.9;
        g.globalAlpha = 0.35;
        g.beginPath();
        g.moveTo(s.x - s.vx * 0.12, s.z - s.vz * 0.12);
        g.lineTo(s.x, s.z);
        g.stroke();
        g.globalAlpha = 1;
      }
      g.fillStyle = color;
      g.beginPath();
      g.arc(s.x, s.z, r, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "rgba(10,12,30,0.65)";
      g.beginPath();
      g.arc(s.x, s.z, r * 0.62, 0, Math.PI * 2);
      g.fill();
      if (s.bracing) {
        g.strokeStyle = "#ffffff";
        g.lineWidth = 0.09;
        g.beginPath();
        g.arc(s.x, s.z, r + 0.12, 0, Math.PI * 2);
        g.stroke();
      }
      // Which way it faces, and the player's number (so colours aren't the only clue).
      g.fillStyle = "#ffffff";
      g.beginPath();
      g.arc(s.x + Math.cos(s.face) * r * 0.78, s.z + Math.sin(s.face) * r * 0.78, r * 0.12, 0, Math.PI * 2);
      g.fill();
      g.font = `800 ${(r * 0.8).toFixed(2)}px 'Bricolage Grotesque', sans-serif`;
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(playerNumber(p?.color ?? 0)), s.x, s.z + r * 0.04);
      g.globalAlpha = 1;
    }

    g.fillStyle = "#ffe9a8";
    for (let i = sparks.length - 1; i >= 0; i--) {
      const sp = sparks[i];
      sp.life -= dt;
      if (sp.life <= 0) { sparks.splice(i, 1); continue; }
      sp.x += sp.vx * dt;
      sp.z += sp.vz * dt;
      g.globalAlpha = Math.min(1, sp.life * 3);
      g.fillRect(sp.x - 0.04, sp.z - 0.04, 0.08, 0.08);
    }
    g.globalAlpha = 1;
    g.restore();
    banner.update(game);
  }

  return {
    frame,
    setLow(on) { low = on; },
    get low() { return low; },
    destroy() { banner.clear(); },
  };
}
