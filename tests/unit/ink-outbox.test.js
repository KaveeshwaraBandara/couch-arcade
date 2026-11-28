// The drawer's phone sends its drawing as numbered ink messages (controller/ink-outbox.js). These
// tests play the phone and the big screen against each other: what arrives builds the same drawing
// the phone shows, and lost messages are noticed and sent again.
import { test } from "node:test";
import assert from "node:assert/strict";
import { InkOutbox, SEND_GAP, RESYNC_GAP } from "../../web/js/controller/ink-outbox.js";
import { createDrawing, applyInk } from "../../web/js/games/scribble-rush/sim/ink.js";
import { createGame, addPlayer, startGame, chooseWord, ink, takeEvents } from "../../web/js/games/scribble-rush/sim/game.js";

// A phone: its own drawing and the outbox, driven like draw-pad.js drives them.
function phone() {
  const d = createDrawing();
  const out = new InkOutbox();
  const act = (m) => {
    if (!applyInk(d, m)) return;
    if (m.p) out.points(m.n, m.c, m.s, m.p, !!m.b);
    else if (m.f) out.fill(m.f[0], m.f[1], m.c);
    else if (m.u) out.undo();
    else if (m.x) out.clear();
  };
  return { d, out, act };
}

// Everything the outbox would send, one message per tick.
function drain(out, start = 0) {
  const sent = [];
  for (let now = start; now < start + 600000; now += 10) {
    const m = out.take(now);
    if (m) sent.push(m);
    else if (!out.queue.length) break;
  }
  return sent;
}

const ops = (d) => JSON.stringify(d.ops);

test("a line's points pile up in one message; fills, undos and clears keep their place", () => {
  const { d, out, act } = phone();
  act({ n: 1, c: 2, s: 1, p: [10, 10], b: 1 });
  act({ n: 1, c: 2, s: 1, p: [20, 12] });
  act({ n: 1, c: 2, s: 1, p: [30, 15, 40, 19] });
  act({ f: [500, 300], c: 4 });
  act({ n: 2, c: 0, s: 3, p: [100, 100], b: 1 });
  act({ u: 1 });
  act({ x: 1 });
  const sent = drain(out);
  assert.deepEqual(sent.map((m) => m.q), [1, 2, 3, 4, 5], "numbered from 1");
  assert.deepEqual(sent[0], { t: "ink", n: 1, c: 2, s: 1, p: [10, 10, 20, 12, 30, 15, 40, 19], b: 1, q: 1 });
  const host = createDrawing();
  for (const m of sent) applyInk(host, m);
  assert.equal(ops(host), ops(d), "the big screen ends up with the phone's drawing");
});

test("at most one message a tenth of a second, and never more than 120 points in one", () => {
  const { out, act } = phone();
  const p = [];
  for (let i = 0; i < 300; i++) p.push(i % 1000, (i * 3) % 625);
  act({ n: 1, c: 0, s: 1, p: p.slice(0, 2), b: 1 });
  act({ n: 1, c: 0, s: 1, p: p.slice(2) });
  assert.ok(out.take(0));
  assert.equal(out.take(SEND_GAP - 1), null, "too soon");
  assert.ok(out.take(SEND_GAP));
  const rest = drain(out, SEND_GAP * 2);
  for (const m of rest) assert.ok(m.p.length <= 240);
  assert.equal(rest.length, 1, "300 points: three messages in all");
});

test("lost messages: the big screen sees the gap, the phone sends the whole drawing again", () => {
  const game = createGame(5);
  addPlayer(game, "a", "Ada");
  addPlayer(game, "b", "Bo");
  startGame(game);
  chooseWord(game, game.drawer, 0);
  takeEvents(game);
  const { d, out, act } = phone();
  act({ n: 1, c: 0, s: 1, p: [10, 10, 50, 50], b: 1 });
  act({ f: [900, 500], c: 3 });
  act({ n: 2, c: 5, s: 2, p: [200, 200, 220, 260], b: 1 });
  act({ n: 3, c: 6, s: 2, p: [300, 300], b: 1 });
  const sent = drain(out);
  assert.equal(sent.length, 4);
  // The second and third never arrive (the phone's wifi dropped for a moment).
  ink(game, game.drawer, sent[0]);
  assert.equal(game.inkGap, false);
  ink(game, game.drawer, sent[3]);
  assert.equal(game.inkGap, true, "message 4 after 1: two are missing");
  assert.deepEqual(takeEvents(game).map((e) => e.kind), ["inkGap"], "the drawer's phone is told");
  // More drawing while the news travels: not drawn yet (it'll come with the resend).
  act({ n: 4, c: 1, s: 0, p: [600, 100], b: 1 });
  for (const m of drain(out, 100000)) assert.equal(ink(game, game.drawer, m), false);

  out.resync(d.ops);
  const again = drain(out, 200000);
  assert.equal(again[0].r, 1, "starts with { r: 1 }");
  assert.ok(again.every((m, i) => i === 0 || !m.r));
  for (const m of again) ink(game, game.drawer, m);
  assert.equal(game.inkGap, false);
  assert.equal(ops(game.drawing), ops(d), "the big screen has every line again");
  assert.equal(out.resyncQ, again[0].q);
});

test("a resend goes out twice as fast, then back to normal", () => {
  const { d, out, act } = phone();
  for (let i = 1; i <= 5; i++) act({ n: i, c: 0, s: 1, p: [i * 10, i * 10], b: 1 });
  drain(out);
  out.resync(d.ops);
  assert.ok(out.take(1e6));
  assert.ok(out.take(1e6 + RESYNC_GAP), "catching up: every 50 ms");
  drain(out, 2e6);
  act({ n: 9, c: 0, s: 1, p: [5, 5], b: 1 });
  act({ n: 10, c: 0, s: 1, p: [6, 6], b: 1 });
  assert.ok(out.take(3e6));
  assert.equal(out.take(3e6 + RESYNC_GAP), null, "drawing again: every 100 ms");
});

test("the big screen asks again if the resend itself goes missing", () => {
  const game = createGame(9);
  addPlayer(game, "a", "Ada");
  addPlayer(game, "b", "Bo");
  startGame(game);
  chooseWord(game, game.drawer, 0);
  takeEvents(game);
  ink(game, game.drawer, { q: 1, n: 1, c: 0, s: 1, p: [1, 1], b: 1 });
  ink(game, game.drawer, { q: 3, n: 1, c: 0, s: 1, p: [2, 2] });
  assert.equal(takeEvents(game).length, 1);
  for (let q = 4; q < 23; q++) ink(game, game.drawer, { q, n: 1, c: 0, s: 1, p: [q, q] });
  assert.equal(takeEvents(game).length, 0, "not on every message");
  ink(game, game.drawer, { q: 23, n: 1, c: 0, s: 1, p: [3, 3] });
  assert.deepEqual(takeEvents(game).map((e) => e.kind), ["inkGap"], "but again after a while");
});
