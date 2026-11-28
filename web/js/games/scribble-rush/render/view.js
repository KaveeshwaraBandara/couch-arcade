// Scribble Rush on a big screen: a sheet of paper taped to a desk under a lamp, with the drawing
// appearing on it as the drawer's finger moves, the pen where it is, and paper confetti when
// someone gets it. Plain 2D canvas, so it runs on anything. The words around it (scores, the hint,
// the guesses) are the HUD (ui.js), placed round the paper by the CSS variables set here.
//
// Ink arrives from the phone ten times a second; the Pacer lays each batch down over the next tenth
// of a second, so lines flow onto the paper the way they were drawn instead of jumping.
//
// The desk, its light and the paper's soft shadow never move, so they're painted once into a
// canvas of their own (`still`) whenever the size changes; and a frame where nothing moved (no new
// ink, no pen, no confetti) isn't drawn at all; while only the drawing changes, only the paper and
// what's just round it (the tape, the pen) are repainted. A big blurred shadow and a whole screen
// repainted 60 times a second are what make a 2D canvas slow on a weak laptop.
import { COLORS } from "../../../sim/constants.js";
import { PAPER_W, PAPER_H } from "../constants.js";
import { Paper } from "./paper.js";

const CATCH_UP = 0.12; // seconds to lay down a batch of ink
const PEN_SHOWN = 0.5; // the pen stays on the paper this long after the last point
const AROUND = 140; // px round the paper that a frame repaints: the pen (and its shadow) reaches this far out

export function createScribbleView(canvas) {
  const g = canvas.getContext("2d");
  const paper = new Paper();
  const pacer = new Pacer();
  const desk = deskTexture();
  const grain = grainTexture();
  let low = false;
  let rect = { x: 0, y: 0, w: 0, h: 0 };
  let size = "";
  const still = document.createElement("canvas"); // the desk, the light and the paper's shadow
  let stillKey = "", lastKey = "", scale = 1, hadBits = false;
  let penAt = 0, time = 0, lastPoints = 0;
  const bits = []; // confetti

  // Where the paper goes: between the scores (left) and the guesses (right), under the hint.
  function layout() {
    const dpr = Math.min(2, devicePixelRatio || 1) * (low ? 0.75 : 1);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const key = `${w}x${h}@${dpr}`;
    if (key === size) return;
    size = key;
    canvas.width = Math.round(w * dpr);
    canvas.height = Math.round(h * dpr);
    g.setTransform(dpr, 0, 0, dpr, 0, 0);
    scale = dpr;
    const left = Math.max(250, w * 0.2), right = Math.max(270, w * 0.21);
    const top = Math.max(96, h * 0.15), bottom = Math.max(40, h * 0.07);
    const aw = w - left - right - 32, ah = h - top - bottom;
    const pw = Math.min(aw, ah * (PAPER_W / PAPER_H));
    rect = { x: left + 16 + (aw - pw) / 2, y: top + (ah - pw * (PAPER_H / PAPER_W)) / 2, w: pw, h: pw * (PAPER_H / PAPER_W) };
    const root = canvas.parentElement ?? document.documentElement;
    for (const [k, v] of Object.entries(rect)) root.style.setProperty(`--paper-${k}`, `${Math.round(v)}px`);
  }

  // Paints what never moves: the desk lit from above the paper, and (unless the desk is bare)
  // the sheet itself with its shadow. Only when the size changes or the paper comes or goes.
  function paintStill(bare) {
    const key = `${size}|${bare}`;
    if (key === stillKey) return;
    stillKey = key;
    still.width = canvas.width;
    still.height = canvas.height;
    const s = still.getContext("2d");
    s.setTransform(scale, 0, 0, scale, 0, 0);
    const w = canvas.clientWidth, h = canvas.clientHeight;
    s.fillStyle = desk(s);
    s.fillRect(0, 0, w, h);
    const cx = rect.x + rect.w / 2, cy = rect.y + rect.h / 2;
    const light = s.createRadialGradient(cx, cy - rect.h * 0.2, rect.w * 0.1, cx, cy, Math.max(w, h) * 0.75);
    light.addColorStop(0, "rgba(255, 214, 150, 0.22)");
    light.addColorStop(0.5, "rgba(255, 190, 120, 0.06)");
    light.addColorStop(1, "rgba(0, 0, 0, 0.55)");
    s.fillStyle = light;
    s.fillRect(0, 0, w, h);
    if (bare) return;
    s.shadowColor = "rgba(0, 0, 0, 0.45)";
    s.shadowBlur = 28;
    s.shadowOffsetY = 10;
    s.fillStyle = "#fffdf6";
    s.fillRect(rect.x, rect.y, rect.w, rect.h);
  }

  function frame(game, dt, events) {
    time += dt;
    layout();
    const w = canvas.clientWidth, h = canvas.clientHeight;
    const shown = pacer.update(game.drawing, dt);
    paper.sync(shown);
    if (pacer.points !== lastPoints) { lastPoints = pacer.points; penAt = time; }

    // Confetti for a right guess, in the guesser's colour.
    for (const ev of events) {
      if (ev.kind === "right") {
        const p = game.players?.get(ev.pid);
        burst(p ? COLORS[p.color % COLORS.length] : "#ffd166", low ? 14 : 40);
      } else if (ev.kind === "reveal" && ev.got && ev.got === ev.of) burst(null, low ? 30 : 90);
    }

    // Nothing moved since the last frame? The canvas still shows it.
    const bare = game.phase === "lobby" || game.phase === "results"; // the lobby and results sit on a bare desk
    const drawer = game.players?.get(game.drawer);
    const penOn = !bare && game.phase === "draw" && drawer && time - penAt < PEN_SHOWN;
    const key = `${size}|${bare}|${shown.epoch}|${shown.ops.length}|${pacer.points}|${penOn}`;
    if (key === lastKey && !penOn && !bits.length) return;
    lastKey = key;

    // The whole screen when the desk changed or confetti is (or was just) flying; otherwise only
    // round the paper.
    const whole = stillKey !== `${size}|${bare}` || bits.length > 0 || hadBits;
    hadBits = bits.length > 0;
    paintStill(bare);
    g.save();
    if (!whole) {
      g.beginPath();
      g.rect(rect.x - AROUND, rect.y - AROUND, rect.w + AROUND * 2, rect.h + AROUND * 2);
      g.clip();
    }
    g.drawImage(still, 0, 0, w, h);
    if (bare) {
      updateBits(dt, h);
      g.restore();
      return;
    }

    // The drawing on the paper, and the grain of the paper on top.
    g.imageSmoothingQuality = "high";
    g.drawImage(paper.canvas, rect.x, rect.y, rect.w, rect.h);
    const k = rect.w / PAPER_W;
    paper.drawTail(g, shown, k, rect.x, rect.y);
    if (!low) {
      g.save();
      g.globalCompositeOperation = "multiply";
      g.globalAlpha = 0.5;
      g.fillStyle = grain;
      g.translate(rect.x, rect.y);
      g.fillRect(0, 0, rect.w, rect.h);
      g.restore();
    }
    tape(g, rect.x + rect.w * 0.08, rect.y - 6, -0.12);
    tape(g, rect.x + rect.w * 0.92, rect.y - 6, 0.1);

    // The pen, while the drawer is drawing.
    if (penOn) {
      const last = lastLine(shown);
      if (last) {
        const n = last.p.length;
        pen(g, rect.x + last.p[n - 2] * k, rect.y + last.p[n - 1] * k, COLORS[drawer.color % COLORS.length], Math.min(1, (PEN_SHOWN - (time - penAt)) / 0.2));
      }
    }

    updateBits(dt, h);
    g.restore();
  }

  function burst(color, n) {
    const palette = ["#ef476f", "#ffd166", "#06d6a0", "#118ab2", "#f78c6b"];
    for (let i = 0; i < n; i++) {
      bits.push({
        x: rect.x + Math.random() * rect.w, y: rect.y - 10, vx: (Math.random() - 0.5) * 220, vy: -120 - Math.random() * 260,
        r: Math.random() * Math.PI, vr: (Math.random() - 0.5) * 9, w: 6 + Math.random() * 6, h: 3 + Math.random() * 4,
        color: color && Math.random() < 0.6 ? color : palette[i % palette.length], life: 2.4 + Math.random(),
      });
    }
    if (bits.length > 400) bits.splice(0, bits.length - 400);
  }

  function updateBits(dt, h) {
    for (let i = bits.length - 1; i >= 0; i--) {
      const b = bits[i];
      b.vy += 420 * dt;
      b.vx *= 1 - dt * 0.8;
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.r += b.vr * dt;
      b.life -= dt;
      if (b.life <= 0 || b.y > h + 20) { bits.splice(i, 1); continue; }
      g.save();
      g.translate(b.x, b.y);
      g.rotate(b.r);
      g.scale(1, Math.cos(b.r * 1.7)); // tumbling
      g.globalAlpha = Math.min(1, b.life);
      g.fillStyle = b.color;
      g.fillRect(-b.w / 2, -b.h / 2, b.w, b.h);
      g.restore();
    }
  }

  return {
    frame,
    setLow(on) { low = on; size = ""; lastKey = ""; },
    destroy() {},
  };
}

const lastLine = (d) => { const op = d?.ops[d.ops.length - 1]; return op?.k === "line" && op.p.length >= 2 ? op : null; };

// A strip of masking tape holding the paper down.
function tape(g, x, y, angle) {
  g.save();
  g.translate(x, y);
  g.rotate(angle);
  g.fillStyle = "rgba(236, 222, 186, 0.82)";
  g.shadowColor = "rgba(0, 0, 0, 0.2)";
  g.shadowBlur = 4;
  g.beginPath();
  // Torn ends: a little zig-zag on each side.
  const w = 92, h = 26;
  g.moveTo(-w / 2, -h / 2);
  g.lineTo(w / 2, -h / 2);
  for (let i = 0; i <= 4; i++) g.lineTo(w / 2 + (i % 2 ? -3 : 0), -h / 2 + (h * i) / 4);
  g.lineTo(-w / 2, h / 2);
  for (let i = 4; i >= 0; i--) g.lineTo(-w / 2 + (i % 2 ? 3 : 0), -h / 2 + (h * i) / 4);
  g.fill();
  g.restore();
}

// A felt-tip pen in the drawer's colour, its tip where the line is.
function pen(g, x, y, color, alpha) {
  g.save();
  g.globalAlpha = alpha;
  g.translate(x, y);
  g.rotate(-0.75);
  g.shadowColor = "rgba(0, 0, 0, 0.35)";
  g.shadowBlur = 10;
  g.shadowOffsetX = 6;
  g.shadowOffsetY = 8;
  g.fillStyle = "#2a2a30";
  g.beginPath(); // the tip
  g.moveTo(0, 0);
  g.lineTo(7, -16);
  g.lineTo(-7, -16);
  g.closePath();
  g.fill();
  g.shadowColor = "transparent";
  g.fillStyle = color;
  roundRect(g, -10, -96, 20, 82, 6); // the body
  g.fillStyle = "rgba(255, 255, 255, 0.28)";
  roundRect(g, -7, -92, 5, 74, 3); // its shine
  g.fillStyle = "#1d1d24";
  roundRect(g, -11, -112, 22, 24, 7); // the cap end
  g.restore();
}

function roundRect(g, x, y, w, h, r) {
  g.beginPath();
  g.moveTo(x + r, y);
  g.arcTo(x + w, y, x + w, y + h, r);
  g.arcTo(x + w, y + h, x, y + h, r);
  g.arcTo(x, y + h, x, y, r);
  g.arcTo(x, y, x + w, y, r);
  g.fill();
}

// A dark walnut desk: streaks of grain, made once; desk(g) is it as a pattern for that context.
function deskTexture() {
  const c = document.createElement("canvas");
  c.width = 512;
  c.height = 512;
  const g = c.getContext("2d");
  g.fillStyle = "#2b1d16";
  g.fillRect(0, 0, 512, 512);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < 260; i++) {
    const y = rnd() * 512, a = 0.03 + rnd() * 0.07;
    g.strokeStyle = rnd() < 0.5 ? `rgba(0, 0, 0, ${a})` : `rgba(140, 90, 60, ${a})`;
    g.lineWidth = 1 + rnd() * 3;
    g.beginPath();
    g.moveTo(0, y);
    for (let x = 0; x <= 512; x += 32) g.lineTo(x, y + Math.sin(x * 0.012 + i) * 6 + (rnd() - 0.5) * 2);
    g.stroke();
  }
  return (ctx) => ctx.createPattern(c, "repeat");
}

// The tooth of drawing paper: fine noise, multiplied over the drawing.
function grainTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 256;
  const g = c.getContext("2d");
  const img = g.createImageData(256, 256);
  let seed = 11;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  for (let i = 0; i < img.data.length; i += 4) {
    const v = 236 + rnd() * 19;
    img.data[i] = v;
    img.data[i + 1] = v - 2;
    img.data[i + 2] = v - 6;
    img.data[i + 3] = 255;
  }
  g.putImageData(img, 0, 0);
  return g.createPattern(c, "repeat");
}

// Copies the drawing a little behind the real one, so each batch of points from the phone is laid
// down over CATCH_UP seconds instead of all at once. An undo (or a new drawing) copies straight away.
export class Pacer {
  constructor() {
    this.src = null;
    this.srcEpoch = -1;
    this.view = { ops: [], points: 0, epoch: 0 };
    this.points = 0; // points laid down so far (goes up as the pen moves)
  }

  update(src, dt) {
    if (!src) return this.view;
    const v = this.view;
    if (src !== this.src || src.epoch !== this.srcEpoch || src.ops.length < v.ops.length) {
      this.src = src;
      this.srcEpoch = src.epoch;
      this.view = { ops: src.ops.map(copyOp), points: 0, epoch: v.epoch + 1 };
      return this.view;
    }
    // How many numbers are still to lay down.
    let pending = 0;
    const from = Math.max(0, v.ops.length - 1);
    for (let i = from; i < src.ops.length; i++) {
      const s = src.ops[i];
      pending += s.k === "line" ? s.p.length - (i < v.ops.length ? v.ops[i].p.length : 0) : i < v.ops.length ? 0 : 2;
    }
    if (!pending) return v;
    let budget = Math.max(4, Math.ceil((pending * Math.min(1, dt / CATCH_UP)) / 2) * 2);
    for (let i = from; i < src.ops.length && budget > 0; i++) {
      const s = src.ops[i];
      if (i >= v.ops.length) {
        v.ops.push(s.k === "line" ? { ...s, p: [] } : { ...s });
        if (s.k !== "line") { budget -= 2; continue; }
      }
      if (s.k !== "line") continue;
      const have = v.ops[i].p.length;
      const take = Math.min(budget, s.p.length - have);
      if (take > 0) {
        v.ops[i].p.push(...s.p.slice(have, have + take));
        budget -= take;
        this.points += take / 2;
      }
    }
    return v;
  }
}

const copyOp = (op) => (op.k === "line" ? { ...op, p: op.p.slice() } : { ...op });
