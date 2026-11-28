// Lagoon Links seen from above, drawn with the plain 2D canvas: for browsers without WebGL 2 (old
// TVs and tablets). It only draws: it reads a game and never changes it.
import { COLORS, playerNumber } from "../../../sim/constants.js";
import { BALL_RADIUS, CUP_RADIUS, PIPE_RADIUS } from "../constants.js";
import { holeAt } from "../sim/game.js";
import { spinnerAt, sliderAt, SPINNER_T, HUB_R } from "../sim/parts.js";
import { WALL_T } from "../sim/course.js";
import { Banner } from "./banner.js";

const FELT = "#3f9a4c", FELT_HI = "#4fae5a", SAND = "#e6cf96", WOOD = "#b98552", WATER = "#2bb3c9", BORDER = "#7a4b28";

export function createLinks2D(canvas) {
  const g = canvas.getContext("2d");
  const banner = new Banner(document.getElementById("countdown"));
  let low = false;

  function resize() {
    const box = canvas.parentElement?.getBoundingClientRect() ?? { width: innerWidth, height: innerHeight };
    const dpr = low ? 1 : Math.min(2, devicePixelRatio || 1);
    const w = Math.round(box.width * dpr), h = Math.round(box.height * dpr);
    if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
    canvas.style.width = `${box.width}px`;
    canvas.style.height = `${box.height}px`;
  }

  function frame(game, dt, events = []) {
    resize();
    banner.update(game, events, dt);
    const w = canvas.width, h = canvas.height;
    g.fillStyle = "#f1dfb0"; // the beach
    g.fillRect(0, 0, w, h);
    if (game.phase === "lobby" || game.phase === "results" || !game.holes) return;
    const hole = holeAt(game.holes[game.index] ?? 0);
    const scale = Math.min(w / (hole.W + 1), h / (hole.H + 1));
    g.save();
    g.translate(w / 2, h / 2);
    g.scale(scale, scale);
    // Tiles: felt (checked faintly), sand, wood, water.
    for (const t of hole.tiles) {
      if (t.kind === "void") continue;
      g.fillStyle = t.kind === "water" ? WATER : t.surface === "sand" ? SAND : t.surface === "wood" ? WOOD : (t.c + t.r) % 2 ? FELT : FELT_HI;
      g.beginPath();
      const pts = { nw: [0, 0], ne: [1, 0], se: [1, 1], sw: [0, 1] };
      const keep = { full: ["nw", "ne", "se", "sw"], sw: ["nw", "se", "sw"], se: ["ne", "se", "sw"], nw: ["nw", "ne", "sw"], ne: ["nw", "ne", "se"] }[t.kind === "water" ? "full" : t.shape];
      for (const k of keep) g.lineTo(t.x0 + pts[k][0], t.z0 + pts[k][1]);
      g.closePath();
      g.fill();
      if (t.ramp) { // arrows up the ramp
        g.fillStyle = "rgba(255,255,255,0.25)";
        const a = { n: 0, e: Math.PI / 2, s: Math.PI, w: -Math.PI / 2 }[t.ramp];
        g.save();
        g.translate(t.x0 + 0.5, t.z0 + 0.5);
        g.rotate(a);
        g.beginPath(); g.moveTo(0, -0.3); g.lineTo(0.22, 0.05); g.lineTo(-0.22, 0.05); g.fill();
        g.restore();
      }
    }
    // Borders.
    g.strokeStyle = BORDER;
    g.lineWidth = WALL_T;
    g.lineCap = "round";
    for (const wl of hole.walls) { g.beginPath(); g.moveTo(wl.ax, wl.az); g.lineTo(wl.bx, wl.bz); g.stroke(); }
    // Parts.
    const t = game.holeTime ?? 0;
    for (const p of hole.parts) {
      if (p.type === "spinner") {
        const s = spinnerAt(p, t);
        g.strokeStyle = WOOD; g.lineWidth = SPINNER_T * 2;
        g.beginPath(); g.moveTo(s.ax, s.az); g.lineTo(s.bx, s.bz); g.stroke();
        disc(p.x, p.z, HUB_R, BORDER);
      } else if (p.type === "slider") {
        const s = sliderAt(p, t);
        g.fillStyle = WOOD;
        g.fillRect(s.x - s.hw, s.z - s.hd, s.hw * 2, s.hd * 2);
      } else if (p.type === "bumper") disc(p.x, p.z, p.r, "#e8453c");
      else if (p.type === "rock") disc(p.x, p.z, p.r, "#8b8a86");
      else if (p.type === "pipe") { disc(p.a.x, p.a.z, PIPE_RADIUS, "#20261c"); disc(p.b.x, p.b.z, PIPE_RADIUS * 0.8, "#5d7a3c"); }
    }
    // The cup and its flag.
    disc(hole.cup.x, hole.cup.z, CUP_RADIUS, "#111");
    g.fillStyle = "#e8453c";
    g.beginPath(); g.moveTo(hole.cup.x, hole.cup.z - 0.9); g.lineTo(hole.cup.x + 0.45, hole.cup.z - 0.75); g.lineTo(hole.cup.x, hole.cup.z - 0.6); g.fill();
    g.strokeStyle = "#fff"; g.lineWidth = 0.04;
    g.beginPath(); g.moveTo(hole.cup.x, hole.cup.z); g.lineTo(hole.cup.x, hole.cup.z - 0.9); g.stroke();
    // Balls, their aim lines, numbers.
    for (const pid of game.order ?? []) {
      const p = game.players.get(pid);
      const b = p?.ball;
      if (!b || b.state === "cup" || b.state === "pipe") continue;
      const col = COLORS[p.color % COLORS.length];
      if (b.state === "rest" && !p.done && game.phase === "play") {
        g.strokeStyle = col; g.lineWidth = 0.05; g.setLineDash([0.12, 0.1]);
        g.beginPath(); g.moveTo(b.x, b.z); g.lineTo(b.x + Math.sin(p.aim) * 2.2, b.z - Math.cos(p.aim) * 2.2); g.stroke();
        g.setLineDash([]);
      }
      disc(b.x, b.z, BALL_RADIUS * 1.25, col);
      g.fillStyle = "#fff";
      g.font = "bold 0.2px sans-serif";
      g.textAlign = "center";
      g.textBaseline = "middle";
      g.fillText(String(playerNumber(p.color)), b.x, b.z + 0.01);
    }
    g.restore();
  }

  function disc(x, z, r, color) {
    g.fillStyle = color;
    g.beginPath();
    g.arc(x, z, r, 0, Math.PI * 2);
    g.fill();
  }

  return {
    frame,
    setLow(on) { low = on; },
    get low() { return low; },
    destroy() { banner.clear(); },
  };
}
