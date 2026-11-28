// The drawing, as the list of things done to the paper, so every screen can draw it exactly the
// same and undo can step back. Pure logic (no DOM): render/paper.js turns it into pixels.
//
//   { k: "line", id, c, s, p: [x, y, x, y, …] }   a pen line: ink c, pen size s, its points
//   { k: "fill", c, x, y }                         the paint bucket, tipped at a point
//   { k: "clear" }                                  a fresh sheet (undo brings the old one back)
//
// Points are in paper units (constants.js: 1000 × 625). `epoch` goes up whenever the list changes
// in a way that isn't just "more" (an undo), so whoever draws it knows to start again.
import { PAPER_W, PAPER_H, INKS, SIZES, MAX_OPS, MAX_POINTS, MAX_POINTS_PER_MESSAGE } from "../constants.js";

export function createDrawing() {
  return { ops: [], points: 0, epoch: 0 };
}

const clampInt = (v, lo, hi) => Math.max(lo, Math.min(hi, Math.round(Number(v) || 0)));

// One message of ink from the drawer's phone:
//   { n, c, s, p: [x, y, …], b }  points of line n (b: a new line starts with them)
//   { f: [x, y], c }              the paint bucket
//   { u: 1 }                      undo the last line or fill (or a clear)
//   { x: 1 }                      clear the paper
//   { r: 1 }                      start again from nothing: the phone is about to send its whole
//                                 drawing again (some of its messages were lost on the way)
// Returns true if the drawing changed.
export function applyInk(d, m) {
  if (m.r) {
    d.ops = [];
    d.points = 0;
    d.epoch++;
    return true;
  }
  if (m.u) return undo(d);
  if (m.x) {
    const last = d.ops[d.ops.length - 1];
    if (!last || last.k === "clear" || d.ops.length >= MAX_OPS) return false;
    d.ops.push({ k: "clear" });
    return true;
  }
  const c = clampInt(m.c, 0, INKS.length - 1);
  if (Array.isArray(m.f)) {
    if (d.ops.length >= MAX_OPS) return false;
    d.ops.push({ k: "fill", c, x: clampInt(m.f[0], 0, PAPER_W), y: clampInt(m.f[1], 0, PAPER_H) });
    return true;
  }
  if (!Array.isArray(m.p) || m.p.length < 2) return false;
  const room = Math.min(MAX_POINTS - d.points, MAX_POINTS_PER_MESSAGE);
  if (room <= 0) return false;
  const pts = [];
  for (let i = 0; i + 1 < m.p.length && pts.length < room * 2; i += 2) {
    pts.push(clampInt(m.p[i], 0, PAPER_W), clampInt(m.p[i + 1], 0, PAPER_H));
  }
  const id = clampInt(m.n, 0, 1e9);
  const last = d.ops[d.ops.length - 1];
  if (!m.b && last?.k === "line" && last.id === id) {
    last.p.push(...pts);
  } else {
    if (d.ops.length >= MAX_OPS) return false;
    d.ops.push({ k: "line", id, c, s: clampInt(m.s, 0, SIZES.length - 1), p: pts });
  }
  d.points += pts.length / 2;
  return true;
}

function undo(d) {
  const op = d.ops.pop();
  if (!op) return false;
  if (op.k === "line") d.points -= op.p.length / 2;
  d.epoch++;
  return true;
}

// Where the drawing starts on the paper: after the last clear.
export function visibleFrom(ops) {
  for (let i = ops.length - 1; i >= 0; i--) if (ops[i].k === "clear") return i + 1;
  return 0;
}

// Is there anything on the paper?
export const isBlank = (d) => visibleFrom(d.ops) >= d.ops.length;

// A copy of what's on the paper now (for the gallery at the end): no clears, no history.
export function keepDrawing(d) {
  return d.ops.slice(visibleFrom(d.ops)).map((op) => (op.k === "line" ? { ...op, p: op.p.slice() } : { ...op }));
}

// ---------- Sending it to remote screens ----------
// A screen gets the whole drawing once (and again after an undo), then only what's new: the
// points added to the line being drawn, and any new lines or fills.

export class InkSender {
  constructor() {
    this.reset();
  }

  reset() {
    this.epoch = -1;
    this.ops = 0; // ops sent (the last may have grown since)
    this.lastLen = 0; // how many numbers of the last sent op's points were sent
  }

  // The ink part of a snapshot: { e, all } (everything) or { e, at, more, add } (what's new), or
  // null if nothing changed. `drawingId` changes each turn.
  take(d, drawingId, full = false) {
    const key = `${drawingId}:${d.epoch}`;
    if (full || key !== this.epoch || d.ops.length < this.ops) {
      this.epoch = key;
      this.ops = d.ops.length;
      this.lastLen = lineLength(d.ops[d.ops.length - 1]);
      return { e: key, all: d.ops.map(packOp) };
    }
    const out = { e: key };
    let changed = false;
    if (this.ops > 0) {
      const last = d.ops[this.ops - 1];
      const len = lineLength(last);
      if (len > this.lastLen) {
        out.at = this.ops - 1;
        out.more = last.p.slice(this.lastLen);
        changed = true;
      }
    }
    if (d.ops.length > this.ops) {
      out.add = d.ops.slice(this.ops).map(packOp);
      changed = true;
    }
    this.ops = d.ops.length;
    this.lastLen = lineLength(d.ops[d.ops.length - 1]);
    return changed ? out : null;
  }
}

const lineLength = (op) => (op?.k === "line" ? op.p.length : 0);
const packOp = (op) => (op.k === "line" ? ["l", op.id, op.c, op.s, op.p.slice()] : op.k === "fill" ? ["f", op.c, op.x, op.y] : ["x"]);
const unpackOp = (a) => (a[0] === "l" ? { k: "line", id: a[1], c: a[2], s: a[3], p: a[4] } : a[0] === "f" ? { k: "fill", c: a[1], x: a[2], y: a[3] } : { k: "clear" });

// The other end: keeps a copy of the drawing from what InkSender sent.
export class InkReceiver {
  constructor() {
    this.drawing = createDrawing();
    this.key = null;
  }

  apply(ink) {
    if (!ink) return;
    const d = this.drawing;
    if (ink.all) {
      d.ops = ink.all.map(unpackOp);
      d.epoch++;
      this.key = ink.e;
      return;
    }
    if (ink.e !== this.key) return; // a different drawing: wait for the whole of it
    if (ink.more && d.ops[ink.at]?.k === "line") d.ops[ink.at].p.push(...ink.more);
    if (ink.add) d.ops.push(...ink.add.map(unpackOp));
  }
}
