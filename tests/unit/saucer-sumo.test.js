// Saucer Sumo: the arena, saucer physics, bots and rounds (web/js/games/saucer-sumo/sim/).
import { test } from "node:test";
import assert from "node:assert/strict";
import { TILES, tileAt, tileCenter, solidAt, collapsePlan, tileStates, hexDistance } from "../../web/js/games/saucer-sumo/sim/arena.js";
import { createSaucer, drive, collide } from "../../web/js/games/saucer-sumo/sim/saucers.js";
import { createGame, addPlayer, startGame, stepGame, takeEvents, setInput, standings, saucerOf, backToLobby } from "../../web/js/games/saucer-sumo/sim/game.js";
import { seededRandom } from "../../web/js/sim/random.js";
import { RINGS, SAFE_RING, DRAG, COLLAPSE_START, BRACE_MAX, BRACE_REFILL } from "../../web/js/games/saucer-sumo/constants.js";

const DT = 1 / 60;
const idle = { x: 0, y: 0, dash: false, brace: false };

test("the arena is 91 hexagonal tiles, and every point finds the tile it's on", () => {
  assert.equal(TILES.length, 1 + 3 * RINGS * (RINGS - 1));
  assert.equal(new Set(TILES.map((t) => `${t.q},${t.r}`)).size, TILES.length);
  for (const t of TILES) {
    assert.equal(hexDistance(t.q, t.r), t.ring);
    assert.deepEqual(tileAt(t.x + 0.3, t.z - 0.2), [t.q, t.r]);
  }
  const all = new Uint8Array(TILES.length);
  assert.ok(solidAt(all, 0, 0));
  assert.ok(!solidAt(all, 30, 0), "nothing out past the edge");
  const [x, z] = tileCenter(0, RINGS);
  assert.ok(!solidAt(all, x, z), "the ring after the last is empty");
});

test("rings crumble from the outside in, with a warning first, and the middle never goes", () => {
  const plan = collapsePlan(seededRandom(3));
  const states = new Uint8Array(TILES.length);
  tileStates(plan, COLLAPSE_START - 0.1, states);
  assert.ok(states.every((s) => s === 0), "nothing before the collapse starts");
  tileStates(plan, 200, states);
  for (const t of TILES) assert.equal(states[t.i], t.ring > SAFE_RING ? 2 : 0, `ring ${t.ring}`);
  // Every tile warns (state 1) before it drops.
  const outer = TILES.find((t) => t.ring === RINGS - 1);
  assert.equal(tileStates(plan, plan[outer.i] - 0.5)[outer.i], 1);
  // Outer rings go before inner ones.
  const latest = (ring) => Math.max(...TILES.filter((t) => t.ring === ring).map((t) => plan[t.i]));
  const earliest = (ring) => Math.min(...TILES.filter((t) => t.ring === ring).map((t) => plan[t.i]));
  for (let ring = RINGS - 1; ring > SAFE_RING + 1; ring--) assert.ok(latest(ring) < earliest(ring - 1) + 1, `ring ${ring}`);
});

// Saucer b sits still; saucer a drives at it from the left at full speed (dashing 2 m away if
// `dash`). How far does b slide?
function shove({ dash = false, bBrace = false } = {}) {
  const a = createSaucer("a", -6, 0, 0), b = createSaucer("b", 0, 0, Math.PI);
  const events = [];
  let dashed = false;
  for (let i = 0; i < 240; i++) {
    const press = dash && !dashed && b.x - a.x < 3.4;
    if (press) dashed = true;
    drive(a, { x: 1, dash: press }, DT, events);
    drive(b, { brace: bBrace }, DT, events);
    collide([a, b], i * DT, events);
    if (events.some((e) => e.kind === "bump")) {
      for (let k = 0; k < 180; k++) drive(b, {}, DT, []); // let b glide to a stop
      return { slide: b.x, events };
    }
  }
  return { slide: 0, events };
}

test("a bump shoves the other saucer a couple of metres; a dash much further; bracing resists", () => {
  const bump = shove();
  const dash = shove({ dash: true });
  assert.ok(bump.slide > 1.2 && bump.slide < 3.5, `bump ${bump.slide.toFixed(2)} m`);
  assert.ok(dash.slide > bump.slide * 1.4 && dash.slide < 7, `dash ${dash.slide.toFixed(2)} m`);
  assert.ok(dash.events.some((e) => e.kind === "dash"));
  const braced = shove({ dash: true, bBrace: true });
  assert.ok(braced.slide < dash.slide * 0.6, `braced ${braced.slide.toFixed(2)} m vs ${dash.slide.toFixed(2)} m`);
});

test("top speed is about 7.5 m/s, and a dash can't be spammed", () => {
  const s = createSaucer("a", 0, 0, 0);
  const events = [];
  for (let i = 0; i < 180; i++) drive(s, { x: 1 }, DT, events);
  assert.ok(Math.abs(s.vx - 7.5) < 0.2, `speed ${s.vx}`);
  drive(s, { x: 1, dash: true }, DT, events);
  drive(s, { x: 1, dash: true }, DT, events);
  assert.equal(events.filter((e) => e.kind === "dash").length, 1);
  assert.ok(DRAG > 0);
});

function botGame(seed, bots = 4, wins = 2) {
  const game = createGame(seed);
  game.settings = { wins, bots, skill: "normal" };
  return game;
}

test("bracing lasts as long as the bar, then you have to let go before bracing again", () => {
  const s = createSaucer("a", 0, 0, 0);
  const events = [];
  const hold = { ...idle, brace: true };
  let steps = 0;
  while (s.braceBar > 0 && steps < 1000) { drive(s, hold, DT, events); steps++; }
  assert.ok(Math.abs(steps * DT - BRACE_MAX) < 0.05, `a full bar lasts ${(steps * DT).toFixed(2)} s`);
  for (let i = 0; i < 120; i++) drive(s, hold, DT, events);
  assert.equal(s.bracing, false, "still holding an empty bar: no bracing");
  assert.ok(s.braceBar > 0.9, "and it refills meanwhile");
  drive(s, idle, DT, events);
  drive(s, hold, DT, events);
  assert.equal(s.bracing, true, "let go and press again: bracing");
  assert.ok(BRACE_REFILL > 0);
});

test("bots play whole games: rounds end, knock-outs are credited, someone wins", () => {
  for (const seed of [1, 2, 3]) {
    const game = botGame(seed);
    addPlayer(game, "p1", "Ada");
    assert.equal(startGame(game), true);
    assert.equal(game.saucers.length, 5);
    const rounds = [];
    let t = 0;
    while (game.phase !== "results" && t < 900) {
      // Ada just drives in circles near the middle.
      setInput(game, "p1", { x: Math.cos(t), y: Math.sin(t) });
      stepGame(game, DT);
      t += DT;
      for (const ev of takeEvents(game)) if (ev.kind === "roundOver") rounds.push({ ev, time: game.roundTime });
    }
    assert.equal(game.phase, "results", `seed ${seed}: game finished`);
    assert.ok(rounds.every((r) => r.time < 95), `seed ${seed}: rounds end before the time limit`);
    const top = standings(game)[0];
    assert.equal(top.pid, game.champion);
    assert.ok(top.wins >= 2);
    const kos = [...game.players.values()].reduce((n, p) => n + p.kos, 0);
    assert.ok(kos > 0, "bots knock each other off");
  }
});

test("the same seed plays out the same way", () => {
  const run = () => {
    const game = botGame(9, 3, 1);
    addPlayer(game, "p1", "Ada");
    startGame(game);
    for (let i = 0; i < 60 * 40; i++) stepGame(game, DT);
    return JSON.stringify(game.saucers.map((s) => [s.pid, s.x.toFixed(4), s.z.toFixed(4), s.alive]));
  };
  assert.equal(run(), run());
});

test("countdown, then GO: nobody moves before it", () => {
  const game = botGame(4, 1);
  addPlayer(game, "p1", "Ada");
  startGame(game);
  assert.equal(game.phase, "countdown");
  const me = saucerOf(game, "p1");
  const x = me.x;
  setInput(game, "p1", { x: 1, y: 0 });
  for (let i = 0; i < 60; i++) stepGame(game, DT);
  assert.equal(me.x, x);
  const kinds = [];
  for (let i = 0; i < 160; i++) { stepGame(game, DT); kinds.push(...takeEvents(game).map((e) => e.kind)); }
  assert.ok(kinds.includes("go"));
  assert.notEqual(me.x, x);
});

test("you need two saucers to start; back to the lobby removes the bots", () => {
  const game = botGame(5, 0);
  addPlayer(game, "p1", "Ada");
  assert.equal(startGame(game), false);
  assert.equal(game.phase, "lobby");
  game.settings.bots = 2;
  assert.equal(startGame(game), true);
  assert.equal(game.players.size, 3);
  backToLobby(game);
  assert.equal(game.players.size, 1);
  assert.equal(game.phase, "lobby");
  assert.deepEqual(saucerOf(game, "p1"), null);
  assert.ok(idle);
});
