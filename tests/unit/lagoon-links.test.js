// Lagoon Links: the holes, the ball's physics, the computer golfers and the rules
// (web/js/games/lagoon-links/sim/).
import { test } from "node:test";
import assert from "node:assert/strict";
import { HOLES } from "../../web/js/games/lagoon-links/holes.js";
import { buildHole, groundAt, distanceToCup, aimHint, surface } from "../../web/js/games/lagoon-links/sim/course.js";
import { createBall, putt, stepBall, simulatePutt, puttSpeed } from "../../web/js/games/lagoon-links/sim/ball.js";
import { bestPutt } from "../../web/js/games/lagoon-links/sim/bots.js";
import {
  createGame, addPlayer, startGame, stepGame, takeEvents, setPutt, setAim, standings, totals, holeAt, backToLobby, scoreName,
} from "../../web/js/games/lagoon-links/sim/game.js";
import { LinksSnapshotEncoder, LinksSnapshotDecoder } from "../../web/js/games/lagoon-links/sim/snapshot.js";
import { seededRandom } from "../../web/js/sim/random.js";
import { MAX_PUTT, ROLL_DECEL, MAX_STROKES, PICKUP_SCORE, INTRO_TIME, SCORECARD_TIME, WATER_BACK } from "../../web/js/games/lagoon-links/constants.js";

const DT = 1 / 60;
const NORTH = 0, EAST = Math.PI / 2, WEST = -Math.PI / 2;

// A plain test green: 20 tiles long, 3 wide, walled all round, tee at the west end, cup in the
// south-east corner (out of the way of a ball rolling east from the tee).
const LANE = buildHole({ name: "lane", par: 2, map: ["######################", "#....................#", "#T...................#", "#...................H#", "######################"] });

test("every hole's plan is a neat rectangle with a tee and a cup the tee can reach", () => {
  for (const def of HOLES) {
    const widths = new Set(def.map.map((row) => [...row].length));
    assert.equal(widths.size, 1, `${def.name}: every row the same width`);
    if (def.levels) assert.deepEqual(def.levels.map((r) => r.length), def.map.map((r) => [...r].length), `${def.name}: levels match`);
    const hole = buildHole(def);
    assert.ok(Number.isFinite(distanceToCup(hole, hole.tee.x, hole.tee.z)), `${def.name}: the tee can reach the cup`);
    assert.equal(groundAt(hole, hole.cup.x, hole.cup.z).tile.ramp, null, `${def.name}: the cup is on flat felt`);
    assert.ok(def.par >= 2 && def.par <= 4, `${def.name}: par 2 to 4`);
  }
});

test("the borders are closed: hundreds of random putts end on the felt, in the cup or in the water", () => {
  const rand = seededRandom(7);
  for (const def of HOLES) {
    const hole = buildHole(def);
    const hasWater = def.map.some((row) => row.includes("~"));
    for (let i = 0; i < 120; i++) {
      const r = simulatePutt(hole, hole.tee.x, hole.tee.z, rand() * Math.PI * 2, 0.1 + rand() * 0.9, rand() * 10);
      const off = r.events.find((e) => e.kind === "water" && !e.splash);
      assert.equal(off, undefined, `${def.name}: a ball got off the course`);
      if (r.ball.state === "water") assert.ok(hasWater, `${def.name}: water without water tiles`);
      if (r.ball.state === "rest") assert.equal(groundAt(hole, r.ball.x, r.ball.z).kind, "floor");
    }
  }
});

test("the computer's planner can hole every hole in par from the tee", () => {
  for (const def of HOLES) {
    const hole = buildHole(def);
    let { x, z } = hole.tee;
    let t = 0, strokes = 0, holed = false;
    while (strokes < def.par + 2 && !holed) {
      const shot = bestPutt(hole, x, z, t);
      const r = simulatePutt(hole, x, z, shot.angle, shot.power, t);
      strokes += r.ball.state === "water" ? 2 : 1;
      holed = r.ball.state === "cup";
      if (r.ball.state === "rest") ({ x, z } = r.ball);
      t += r.time + 2;
    }
    assert.ok(holed && strokes <= def.par, `${def.name}: holed in ${strokes}, par ${def.par}`);
  }
});

test("on flat felt the ball rolls about as far as the power says, and stops", () => {
  const roll = (power) => {
    const r = simulatePutt(LANE, LANE.tee.x, LANE.tee.z, EAST, power);
    assert.equal(r.ball.state, "rest");
    return r.ball.x - LANE.tee.x;
  };
  const full = roll(1), half = roll(0.5), tenth = roll(0.1);
  assert.ok(full > 16 && full < 20, `full power rolls ${full.toFixed(1)} tiles`); // the far wall is at 18.5
  assert.ok(Math.abs(half / roll(0.25) - 2) < 0.3, "twice the power, about twice as far");
  assert.ok(tenth > 1 && tenth < 2.5, `a tap rolls ${tenth.toFixed(2)}`);
  assert.ok(Math.abs(puttSpeed(1) - MAX_PUTT) < 1e-9);
  // Without walls in the way: v² / (2 × deceleration), less a little for drag.
  const ideal = (MAX_PUTT ** 2 * 0.5) / (2 * ROLL_DECEL);
  assert.ok(half < ideal && half > ideal * 0.8, `half power: ${half.toFixed(2)} vs ${ideal.toFixed(2)}`);
});

test("a border bounces the ball back, losing some speed", () => {
  const r = simulatePutt(LANE, LANE.tee.x, LANE.tee.z, NORTH, 0.3);
  assert.ok(r.events.some((e) => e.kind === "wall"));
  assert.ok(r.ball.z > LANE.tee.z - 0.5 && r.ball.z < LANE.tee.z + 1.4, "it came back off the north border");
});

test("ramps: too gentle and the ball rolls back down; it never rests on a slope", () => {
  const hill = buildHole({ name: "ramp", par: 2, map: ["#####", "#.H.#", "#...#", "#^^^#", "#.T.#", "#...#", "#####"], levels: ["00000", "01110", "01110", "00000", "00000", "00000", "00000"] });
  const s = surface(hill, 0, 0);
  assert.ok(s.gz < 0, "the ramp rises to the north");
  const weak = simulatePutt(hill, hill.tee.x, hill.tee.z, NORTH, 0.04);
  assert.ok(weak.ball.z > -0.05, `a weak putt ends below the ramp (z ${weak.ball.z.toFixed(2)})`);
  const strong = simulatePutt(hill, hill.tee.x, hill.tee.z, NORTH, 0.3);
  assert.ok(strong.ball.z < -1 || strong.ball.state === "cup", "a firm one gets up onto the top");
});

test("the cup takes a ball that arrives gently and spits out one that's too fast", () => {
  const near = { x: LANE.cup.x - 2, z: LANE.cup.z };
  const gentle = simulatePutt(LANE, near.x, near.z, EAST, 0.12);
  assert.equal(gentle.ball.state, "cup");
  assert.ok(gentle.events.some((e) => e.kind === "cup"));
  const hard = simulatePutt(LANE, near.x, near.z, EAST + 0.06, 0.9);
  assert.notEqual(hard.ball.state, "cup");
  assert.ok(hard.events.some((e) => e.kind === "lip"));
});

test("the water costs a stroke and the ball comes back to where it was putted from", () => {
  const game = createGame(1);
  game.settings.bots = 0;
  addPlayer(game, "a", "Ada");
  startAt(game, 3); // Lagoon Bridge
  const p = game.players.get("a");
  const hole = holeAt(3);
  // Straight off the island into the lagoon.
  setPutt(game, "a", aimHint(hole, hole.tee.x, hole.tee.z) + 0.6, 0.5);
  const seen = run(game, 6);
  assert.ok(seen.some((e) => e.kind === "water" && e.splash));
  assert.ok(seen.some((e) => e.kind === "back"));
  assert.equal(p.strokes, 2, "one putt and one penalty");
  assert.equal(p.ball.state, "rest");
  assert.ok(Math.hypot(p.ball.x - hole.tee.x, p.ball.z - hole.tee.z) < 1e-6);
  assert.ok(WATER_BACK < 6);
});

test("a pipe swallows the ball and sends it out the other end", () => {
  const hole = holeAt(6); // Pipe Dream
  const pipe = hole.parts.find((q) => q.type === "pipe");
  const ball = createBall(pipe.a.x - 1, pipe.a.z);
  putt(ball, EAST, 0.1);
  const events = [];
  for (let i = 0; i < 400 && ball.state !== "rest"; i++) stepBall(ball, hole, i * DT, DT, events);
  assert.ok(events.some((e) => e.kind === "pipeIn") && events.some((e) => e.kind === "pipeOut"));
  assert.ok(Math.hypot(ball.x - pipe.b.x, ball.z - pipe.b.z) < 4, "it came out near the exit");
});

test("everyone plays the hole at once; six putts without holing it scores seven", () => {
  const game = createGame(2);
  game.settings.bots = 0;
  addPlayer(game, "a", "Ada");
  addPlayer(game, "b", "Bo");
  startGame(game);
  assert.equal(game.phase, "intro");
  assert.equal(setPutt(game, "a", 0, 0.5), false, "no putting during the fly-over");
  run(game, INTRO_TIME + 0.1);
  assert.equal(game.phase, "play");
  const hole = holeAt(game.holes[0]);
  // Ada holes it with the planner's putts; Bo taps the ball six times.
  for (let n = 0; n < 4 && !game.players.get("a").done; n++) {
    const a = game.players.get("a");
    const shot = bestPutt(hole, a.ball.x, a.ball.z, game.holeTime);
    setPutt(game, "a", shot.angle, shot.power);
    for (let k = 0; k < 6 * 60 && a.ball.state === "roll"; k++) stepGame(game, DT);
  }
  assert.ok(game.players.get("a").done, "Ada holed out");
  const bo = game.players.get("b");
  for (let n = 0; n < MAX_STROKES; n++) {
    assert.equal(setPutt(game, "b", WEST, 0.02), true);
    run(game, 1.5);
  }
  assert.equal(setPutt(game, "b", WEST, 0.02), false, "out of putts");
  assert.equal(bo.scores[0], PICKUP_SCORE);
  assert.equal(game.phase, "scorecard");
  assert.equal(standings(game)[0].pid, "a");
  assert.ok(totals(game, game.players.get("a")).strokes <= hole.par + 1);
  run(game, SCORECARD_TIME + 0.1);
  assert.equal(game.phase, "intro");
  assert.equal(game.index, 1);
});

test("the hole's clock: when it runs out, everyone not in yet scores seven", () => {
  const game = createGame(3);
  game.settings.bots = 0;
  game.settings.time = 60;
  addPlayer(game, "a", "Ada");
  startGame(game);
  const seen = run(game, INTRO_TIME + 61);
  assert.ok(seen.some((e) => e.kind === "hurry"));
  assert.equal(game.phase, "scorecard");
  assert.equal(game.players.get("a").scores[0], PICKUP_SCORE);
});

test("computer golfers line up and putt by themselves, and a 3-hole game ends in the results", () => {
  const game = createGame(4);
  game.settings.bots = 2;
  game.settings.holes = 3;
  game.settings.skill = "hard";
  addPlayer(game, "a", "Ada");
  startGame(game);
  assert.deepEqual(game.holes.length, 3);
  // Ada leaves; the bots play on to the end.
  game.players.get("a").connected = false;
  const seen = run(game, 3 * (INTRO_TIME + 95 + SCORECARD_TIME));
  assert.equal(game.phase, "results");
  const bots = standings(game).filter((p) => p.kind === "bot");
  for (const b of bots) {
    assert.equal(b.scores.length, 3);
    assert.ok(totals(game, b).strokes < 3 * PICKUP_SCORE, `${b.name} actually played`);
  }
  assert.ok(seen.some((e) => e.kind === "putt" && e.pid === "bot1"));
  assert.ok(seen.some((e) => e.kind === "gameOver"));
  backToLobby(game);
  assert.equal(game.players.size, 0, "the bots go, and so does Ada, who had left");
});

test("aims from phones are kept, and snapshots carry balls, aims and the scorecard", () => {
  const game = createGame(5);
  game.settings.bots = 1;
  addPlayer(game, "a", "Ada");
  startGame(game);
  setAim(game, "a", 1.234);
  run(game, INTRO_TIME + 3);
  const enc = new LinksSnapshotEncoder(), dec = new LinksSnapshotDecoder();
  const s = dec.apply(enc.encode(game, [], 0));
  assert.equal(s.phase, "play");
  assert.equal(s.players.get("a").aim.toFixed(3), "1.234");
  assert.ok(Math.abs(s.players.get("a").ball.x - game.players.get("a").ball.x) < 0.001);
  assert.deepEqual(s.holes, game.holes);
  // A later snapshot without the line-up still updates the balls.
  setPutt(game, "a", 1.234, 0.4);
  run(game, 0.5);
  const s2 = dec.apply(enc.encode(game, [], 1));
  assert.equal(s2.players.get("a").ball.state, "roll");
  assert.equal(s2.players.get("a").strokes, 1);
});

test("score names", () => {
  assert.equal(scoreName(1, 3), "Hole in one!");
  assert.equal(scoreName(2, 3), "Birdie!");
  assert.equal(scoreName(3, 3), "Par");
  assert.equal(scoreName(5, 3), "Double bogey");
});

// Runs the game for `seconds`, returning what happened.
function run(game, seconds) {
  const seen = [];
  for (let i = 0; i < Math.round(seconds / DT); i++) {
    stepGame(game, DT);
    seen.push(...takeEvents(game));
  }
  return seen;
}

// Starts playing hole number `n` of the course straight away (no fly-over).
function startAt(game, n) {
  game.settings.holes = 9;
  game.phase = "lobby";
  startGame(game);
  game.index = n;
  game.holes = HOLES.map((_, i) => i);
  game.phase = "intro";
  game.timer = INTRO_TIME;
  // Back on this hole's tee.
  for (const p of game.players.values()) {
    const hole = holeAt(n);
    Object.assign(p.ball, { x: hole.tee.x, z: hole.tee.z, fromX: hole.tee.x, fromZ: hole.tee.z });
  }
  stepGame(game, DT);
}
