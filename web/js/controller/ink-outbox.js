// What the drawer's phone sends to the big screen (Scribble Rush), in order, at most one message a
// tenth of a second. A line's points pile up in its message until it goes; fills, undos and clears
// wait their turn behind it, so the big screen does everything in the order it was drawn.
//
// Every message is numbered (q). If some get lost (the phone's connection dropped for a moment)
// the big screen sees the gap and says so; resync() then sends the whole drawing again after
// { r: 1 } ("start again from nothing"). No DOM here, so it's tested in Node.
import { MAX_POINTS_PER_MESSAGE } from "../games/scribble-rush/constants.js";

export const SEND_GAP = 100; // ms between messages while drawing
export const RESYNC_GAP = 50; // …and while sending a whole drawing again (it's a one-off)
const MAX_NUMBERS = MAX_POINTS_PER_MESSAGE * 2;

export class InkOutbox {
  constructor() {
    this.reset();
  }

  // A new drawing: nothing queued, numbering from 1.
  reset() {
    this.queue = [];
    this.q = 0;
    this.lastSent = -Infinity;
    this.resyncQ = 0; // the number of the last { r: 1 } sent
    this.catchingUp = false; // sending a whole drawing again
  }

  // Points of line `n` ([x, y, …] in paper units). `first`: the line starts with these.
  points(n, c, s, p, first = false) {
    let i = 0;
    const last = this.queue[this.queue.length - 1];
    if (!first && last?.n === n) {
      i = Math.min(p.length, MAX_NUMBERS - last.p.length);
      last.p.push(...p.slice(0, i));
    }
    for (; i < p.length; i += MAX_NUMBERS) {
      const m = { n, c, s, p: p.slice(i, i + MAX_NUMBERS) };
      if (first && i === 0) m.b = 1;
      this.queue.push(m);
    }
  }

  fill(x, y, c) { this.queue.push({ f: [x, y], c }); }
  undo() { this.queue.push({ u: 1 }); }
  clear() { this.queue.push({ x: 1 }); }

  // Sends the drawing `ops` (sim/ink.js) again from scratch, instead of anything still queued.
  resync(ops) {
    this.queue = [{ r: 1 }];
    this.catchingUp = true;
    for (const op of ops) {
      if (op.k === "line") this.points(op.id, op.c, op.s, op.p, true);
      else if (op.k === "fill") this.fill(op.x, op.y, op.c);
      else this.clear();
    }
  }

  // The next message to send at time `now` (ms), numbered, or null if it isn't time yet.
  take(now) {
    if (!this.queue.length || now - this.lastSent < (this.catchingUp ? RESYNC_GAP : SEND_GAP)) return null;
    this.lastSent = now;
    const m = { t: "ink", ...this.queue.shift(), q: ++this.q };
    if (m.r) this.resyncQ = m.q;
    if (!this.queue.length) this.catchingUp = false;
    return m;
  }
}
