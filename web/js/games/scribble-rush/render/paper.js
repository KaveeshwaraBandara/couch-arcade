// Turns a drawing (sim/ink.js) into pixels on a canvas of its own, the same way on the TV, remote
// screens, the drawer's phone and the gallery at the end.
//
// Lines are smoothed by curving through the midpoints between the points the finger left, which
// is what makes a quick scribble on a phone look like a pen line rather than a chain of straight
// bits. New points are added to the canvas as they come, curve by curve; only an undo redraws it
// all. The last little piece of the line being drawn (from its last midpoint to the finger) isn't
// kept on the canvas, because the next point bends it: drawTail() puts it on top each frame.
import { PAPER_W, PAPER_H, RASTER, INKS, SIZES, ERASER } from "../constants.js";
import { visibleFrom } from "../sim/ink.js";

export const PAPER_COLOR = INKS[ERASER];

export class Paper {
  constructor(scale = RASTER) {
    this.scale = scale;
    this.canvas = document.createElement("canvas");
    this.canvas.width = Math.round(PAPER_W * scale);
    this.canvas.height = Math.round(PAPER_H * scale);
    this.g = this.canvas.getContext("2d");
    this.source = null;
    this.epoch = -1;
    this.count = 0; // ops drawn (the last may still be growing)
    this.partial = 0; // numbers of the last op's points drawn, if it's a line
    this.wipe();
  }

  wipe() {
    this.g.fillStyle = PAPER_COLOR;
    this.g.fillRect(0, 0, this.canvas.width, this.canvas.height);
  }

  // Brings the canvas up to date with the drawing. Returns true if anything changed.
  sync(d) {
    if (!d) return false;
    const ops = d.ops;
    if (d !== this.source || d.epoch !== this.epoch || ops.length < this.count) {
      this.source = d;
      this.epoch = d.epoch;
      this.redraw(ops);
      return true;
    }
    let changed = false;
    if (this.count > 0) {
      const last = ops[this.count - 1];
      if (last.k === "line" && last.p.length > this.partial) {
        this.curves(last, this.partial);
        this.partial = last.p.length;
        changed = true;
      }
    }
    if (ops.length > this.count) {
      if (this.count > 0) this.tail(this.g, ops[this.count - 1]); // that line is finished now
      for (let i = this.count; i < ops.length; i++) {
        this.op(ops[i]);
        if (i < ops.length - 1) this.tail(this.g, ops[i]);
      }
      this.count = ops.length;
      const last = ops[ops.length - 1];
      this.partial = last.k === "line" ? last.p.length : 0;
      changed = true;
    }
    return changed;
  }

  redraw(ops) {
    this.wipe();
    for (let i = visibleFrom(ops); i < ops.length; i++) {
      this.op(ops[i]);
      if (i < ops.length - 1) this.tail(this.g, ops[i]);
    }
    this.count = ops.length;
    const last = ops[ops.length - 1];
    this.partial = last?.k === "line" ? last.p.length : 0;
  }

  // Draws the whole drawing, finished (for the gallery).
  finish(ops) {
    this.redraw(ops);
    const last = ops[ops.length - 1];
    if (last) this.tail(this.g, last);
    return this.canvas;
  }

  op(op) {
    if (op.k === "line") this.curves(op, 0);
    else if (op.k === "fill") this.fill(op.x, op.y, INKS[op.c] ?? INKS[0]);
    else this.wipe();
  }

  pen(g, op, k = this.scale) {
    g.strokeStyle = g.fillStyle = INKS[op.c] ?? INKS[0];
    g.lineWidth = (SIZES[op.s] ?? SIZES[1]) * k;
    g.lineCap = "round";
    g.lineJoin = "round";
  }

  // The line's curves from point number `from` (an index into p, counted in numbers, so even).
  curves(op, from) {
    const p = op.p, k = this.scale, g = this.g;
    const n = p.length / 2;
    if (n < 1) return;
    this.pen(g, op);
    if (from === 0) {
      // A dot where the line starts (a tap is just this).
      g.beginPath();
      g.arc(p[0] * k, p[1] * k, (g.lineWidth / 2), 0, Math.PI * 2);
      g.fill();
    }
    const first = Math.max(1, from / 2);
    if (first >= n) return;
    g.beginPath();
    // Each piece runs from the midpoint before a point to the midpoint after it, bending at it.
    const mid = (i) => [((p[2 * i - 2] + p[2 * i]) / 2) * k, ((p[2 * i - 1] + p[2 * i + 1]) / 2) * k];
    const start = first === 1 ? [p[0] * k, p[1] * k] : mid(first - 1);
    g.moveTo(start[0], start[1]);
    for (let i = first; i < n; i++) {
      const [mx, my] = mid(i);
      g.quadraticCurveTo(p[2 * i - 2] * k, p[2 * i - 1] * k, mx, my);
    }
    g.stroke();
  }

  // The last straight bit of a line, from its last midpoint to its last point, on any canvas
  // (`k` pixels per paper unit, `ox`, `oy` where the paper's corner is).
  tail(g, op, k = this.scale, ox = 0, oy = 0) {
    if (op?.k !== "line" || op.p.length < 4) return;
    const p = op.p, n = p.length;
    this.pen(g, op, k);
    g.beginPath();
    g.moveTo(ox + ((p[n - 4] + p[n - 2]) / 2) * k, oy + ((p[n - 3] + p[n - 1]) / 2) * k);
    g.lineTo(ox + p[n - 2] * k, oy + p[n - 1] * k);
    g.stroke();
  }

  // The live tail of the drawing's last line, on top of a copy of this paper drawn at (ox, oy).
  drawTail(g, d, k, ox, oy) {
    const last = d?.ops[d.ops.length - 1];
    if (last) this.tail(g, last, k, ox, oy);
  }

  // The paint bucket: floods the patch of (nearly) one colour around the point, then one pixel
  // further, so the soft edge of the lines round it is covered too.
  fill(x, y, color) {
    const W = this.canvas.width, H = this.canvas.height;
    const sx = Math.min(W - 1, Math.max(0, Math.round(x * this.scale)));
    const sy = Math.min(H - 1, Math.max(0, Math.round(y * this.scale)));
    const img = this.g.getImageData(0, 0, W, H);
    const px = new Uint32Array(img.data.buffer);
    const fill = packColor(color);
    const target = px[sy * W + sx];
    if (near(target, fill, 8)) return;
    const mask = new Uint8Array(W * H);
    const stack = [sx, sy];
    while (stack.length) {
      const yy = stack.pop(), xx0 = stack.pop();
      let xx = xx0;
      const row = yy * W;
      while (xx > 0 && !mask[row + xx - 1] && near(px[row + xx - 1], target, 46)) xx--;
      let up = false, down = false;
      for (; xx < W && !mask[row + xx] && near(px[row + xx], target, 46); xx++) {
        mask[row + xx] = 1;
        if (yy > 0) {
          const ok = !mask[row - W + xx] && near(px[row - W + xx], target, 46);
          if (ok && !up) stack.push(xx, yy - 1);
          up = ok;
        }
        if (yy < H - 1) {
          const ok = !mask[row + W + xx] && near(px[row + W + xx], target, 46);
          if (ok && !down) stack.push(xx, yy + 1);
          down = ok;
        }
      }
    }
    for (let i = 0; i < mask.length; i++) {
      if (!mask[i]) continue;
      px[i] = fill;
      // One pixel further into the edge of whatever stopped the fill.
      if (i % W > 0 && !mask[i - 1]) px[i - 1] = fill;
      if (i % W < W - 1 && !mask[i + 1]) px[i + 1] = fill;
      if (i >= W && !mask[i - W]) px[i - W] = fill;
      if (i < mask.length - W && !mask[i + W]) px[i + W] = fill;
    }
    this.g.putImageData(img, 0, 0);
  }
}

// "#rrggbb" as the 32-bit pixel the canvas stores (little-endian: alpha, blue, green, red).
function packColor(hex) {
  const v = parseInt(hex.slice(1), 16);
  return ((255 << 24) | ((v & 0xff) << 16) | (v & 0xff00) | ((v >> 16) & 0xff)) >>> 0;
}

function near(a, b, tol) {
  return Math.abs((a & 0xff) - (b & 0xff)) <= tol && Math.abs(((a >> 8) & 0xff) - ((b >> 8) & 0xff)) <= tol
    && Math.abs(((a >> 16) & 0xff) - ((b >> 16) & 0xff)) <= tol;
}

// A finished drawing as a small picture (an <img>-ready data URL), for the gallery.
export function thumbnail(ops, width = 360) {
  const paper = new Paper(width / PAPER_W);
  paper.finish(ops);
  return paper.canvas.toDataURL("image/png");
}
