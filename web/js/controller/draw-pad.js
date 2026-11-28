// The drawer's paper on the phone (Scribble Rush): draw with a finger, tip the paint bucket, undo
// and clear. The phone keeps its own copy of the drawing, built from exactly the messages it sends,
// and draws it with the same code as the big screen (render/paper.js), so what you see is what
// everyone sees. The messages go out through an InkOutbox (ink-outbox.js).
import { Paper } from "../games/scribble-rush/render/paper.js";
import { createDrawing, applyInk, visibleFrom } from "../games/scribble-rush/sim/ink.js";
import { PAPER_W, PAPER_H, ERASER } from "../games/scribble-rush/constants.js";
import { InkOutbox } from "./ink-outbox.js";

const MIN_STEP = 2; // paper units: closer points than this add nothing you could see
const MAX_DPR = 2; // a sharper canvas than this costs battery and makes the paint bucket slow

// box: the element the paper fits in (16:10, as big as fits); canvas: the paper.
// send(m) → false if the message couldn't go (no connection).
export function createDrawPad(box, canvas, { send, onChange }) {
  const g = canvas.getContext("2d");
  const outbox = new InkOutbox();
  let d = createDrawing();
  let paper = null;
  let enabled = false;
  let tool = "pen"; // "pen" | "eraser" | "fill"
  let ink = 0, size = 1;
  let line = null; // the line being drawn: { id, pointer, x, y }
  let nextId = 1;
  let dirty = true;
  let lost = false; // a message couldn't be sent: the big screen's copy may be missing lines

  // ---------- Size: the largest 16:10 rectangle that fits the box ----------
  function fit() {
    const w = box.clientWidth, h = box.clientHeight;
    if (!w || !h) return;
    const cw = Math.min(w, h * (PAPER_W / PAPER_H)), ch = cw * (PAPER_H / PAPER_W);
    const dpr = Math.min(MAX_DPR, devicePixelRatio || 1);
    const pw = Math.round(cw * dpr), ph = Math.round(ch * dpr);
    canvas.style.width = `${cw}px`;
    canvas.style.height = `${ch}px`;
    if (canvas.width === pw && canvas.height === ph && paper) return;
    canvas.width = pw;
    canvas.height = ph;
    paper = new Paper(pw / PAPER_W);
    dirty = true;
  }
  new ResizeObserver(fit).observe(box);

  // Where a pointer is, in paper units.
  function at(e) {
    const r = canvas.getBoundingClientRect();
    return [
      Math.max(0, Math.min(PAPER_W, Math.round(((e.clientX - r.left) / r.width) * PAPER_W))),
      Math.max(0, Math.min(PAPER_H, Math.round(((e.clientY - r.top) / r.height) * PAPER_H))),
    ];
  }

  // Does something to the drawing here and queues the same thing for the big screen.
  function act(m) {
    if (!applyInk(d, m)) return false;
    if (m.p) outbox.points(m.n, m.c, m.s, m.p, !!m.b);
    else if (m.f) outbox.fill(m.f[0], m.f[1], m.c);
    else if (m.u) outbox.undo();
    else if (m.x) outbox.clear();
    dirty = true;
    onChange?.();
    return true;
  }

  canvas.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!enabled || line) return;
    const [x, y] = at(e);
    if (tool === "fill") {
      act({ f: [x, y], c: ink });
      return;
    }
    try { canvas.setPointerCapture(e.pointerId); } catch {}
    line = { id: nextId++, pointer: e.pointerId, x, y };
    act({ n: line.id, c: tool === "eraser" ? ERASER : ink, s: size, p: [x, y], b: 1 });
  });
  canvas.addEventListener("pointermove", (e) => {
    if (!line || e.pointerId !== line.pointer) return;
    // Phones report the finger more often than the screen redraws: take every report.
    const all = e.getCoalescedEvents?.() ?? [];
    const p = [];
    for (const ev of all.length ? all : [e]) {
      const [x, y] = at(ev);
      if (Math.hypot(x - line.x, y - line.y) < MIN_STEP) continue;
      p.push(x, y);
      line.x = x;
      line.y = y;
    }
    if (p.length) act({ n: line.id, c: tool === "eraser" ? ERASER : ink, s: size, p });
  });
  const end = (e) => {
    if (!line || (e && e.pointerId !== line.pointer)) return;
    line = null;
  };
  canvas.addEventListener("pointerup", end);
  canvas.addEventListener("pointercancel", end);
  canvas.addEventListener("lostpointercapture", end);

  // Every frame: send what's due, and redraw the paper if it changed.
  function tick(now) {
    const m = outbox.take(now);
    if (m && send(m) === false) lost = true;
    if (dirty && paper) {
      dirty = false;
      paper.sync(d);
      g.drawImage(paper.canvas, 0, 0);
      paper.drawTail(g, d, paper.scale, 0, 0);
    }
    requestAnimationFrame(tick);
  }
  requestAnimationFrame(tick);

  return {
    // A fresh sheet for a new turn.
    start() {
      d = createDrawing();
      outbox.reset();
      line = null;
      nextId = 1;
      lost = false;
      fit();
      dirty = true;
    },
    // The big screen says lines went missing (or a message couldn't be sent): send the drawing
    // again from nothing. Only what's on the paper now goes (undo can't reach behind a clear after
    // this, on either side, so both copies stay the same).
    resync() {
      line = null;
      const ops = d.ops.slice(visibleFrom(d.ops));
      d = { ops, points: ops.reduce((n, op) => n + (op.k === "line" ? op.p.length / 2 : 0), 0), epoch: d.epoch + 1 };
      outbox.resync(ops);
      lost = false;
      dirty = true;
    },
    // Was a message lost since the last resync? And the number of the last resync.
    get lost() { return lost; },
    get resyncQ() { return outbox.resyncQ; },
    setEnabled(on) {
      enabled = on;
      if (!on) line = null;
      canvas.classList.toggle("off", !on);
    },
    setTool(t) { tool = t; },
    setInk(i) { ink = i; if (tool === "eraser") tool = "pen"; },
    setSize(s) { size = s; },
    get tool() { return tool; },
    undo() { line = null; return act({ u: 1 }); },
    clear() { line = null; return act({ x: 1 }); },
    get blank() { return visibleFrom(d.ops) >= d.ops.length; },
    get canUndo() { return d.ops.length > 0; },
    fit,
  };
}
