// Strike Night's game rules, physics and snapshots (no browser needed).
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createGame, addPlayer, removePlayer, startGame, stepGame, takeEvents, bowl, setAim, currentBowler, backToLobby, pickColor,
} from "../../web/js/games/strike-night/sim/game.js";
import { launchBall, stepThrow, pinsSettled } from "../../web/js/games/strike-night/sim/physics.js";
import { freshRack } from "../../web/js/games/strike-night/sim/rack.js";
import { BowlingSnapshotEncoder, BowlingSnapshotDecoder, blendBowling } from "../../web/js/games/strike-night/sim/snapshot.js";
import { nextBall, totalScore } from "../../web/js/games/strike-night/scoring.js";
import { serializeGame, restoreGame } from "../../web/js/games/strike-night/resume.js";
import { seededRandom } from "../../web/js/sim/random.js";
import { MAX_BOWLERS, SKIP_AWAY_AFTER } from "../../web/js/games/strike-night/constants.js";

const DT = 1 / 60;

// Steps until `done(game)` or the time runs out; returns every event on the way.
function run(game, seconds, done = () => false) {
  const events = [];
  for (let t = 0; t < seconds && !done(game); t += DT) {
    stepGame(game, DT);
    events.push(...takeEvents(game));
  }
  return events;
}

// Bowls whenever it's someone's turn, with throws from `pick`, until the game ends.
function playWholeGame(game, pick) {
  const events = [];
  for (let i = 0; i < 400 && game.phase !== "results"; i++) {
    const b = currentBowler(game);
    if (game.phase === "intro" || game.phase === "aim") {
      const t = pick(b, i);
      setAim(game, b.pid, t.aim);
      assert.ok(bowl(game, b.pid, t), "the current bowler can bowl");
    }
    events.push(...takeEvents(game), ...run(game, 15, (g) => g.phase === "intro" || g.phase === "aim" || g.phase === "results"));
  }
  return events;
}

test("a full two-player game ends with valid score sheets", () => {
  const game = createGame(42);
  addPlayer(game, "a", "Ann");
  addPlayer(game, "b", "Ben", "keys");
  assert.ok(startGame(game));
  const rand = seededRandom(7);
  const events = playWholeGame(game, () => ({ aim: rand() * 0.6 - 0.3, speed: 0.3 + rand() * 0.7, curve: rand() * 0.8 - 0.4 }));
  assert.equal(game.phase, "results");
  for (const p of game.players.values()) {
    assert.ok(nextBall(p.rolls).done, `${p.name} finished all 10 frames`);
    assert.ok(p.rolls.every((n) => Number.isInteger(n) && n >= 0 && n <= 10));
    const total = totalScore(p.rolls);
    assert.ok(total >= 0 && total <= 300);
  }
  const results = events.filter((e) => e.kind === "result");
  assert.equal(results.length, game.players.get("a").rolls.length + game.players.get("b").rolls.length);
  assert.ok(events.some((e) => e.kind === "gameOver"));
});

test("bowlers take turns frame by frame, and only the bowler can bowl", () => {
  const game = createGame(1);
  addPlayer(game, "a", "Ann");
  addPlayer(game, "b", "Ben");
  startGame(game);
  assert.equal(currentBowler(game).pid, "a");
  assert.equal(bowl(game, "b", { speed: 0.5, curve: 0 }), false, "not Ben's turn");
  assert.equal(setAim(game, "b", 0.5), false);
  // Ann bowls a gutter ball (far left), then her second ball, then it's Ben's turn.
  setAim(game, "a", -1);
  bowl(game, "a", { speed: 0.5, curve: -1 });
  run(game, 15, (g) => g.phase === "aim");
  assert.equal(game.players.get("a").rolls[0], 0);
  assert.equal(currentBowler(game).pid, "a", "second ball of the frame");
  bowl(game, "a", { speed: 0.5, curve: -1 });
  run(game, 15, (g) => g.phase === "intro");
  assert.equal(currentBowler(game).pid, "b");
  assert.equal(game.turnFrame, 1);
});

test("a gutter ball scores 0 and is reported as a gutter", () => {
  const game = createGame(3);
  addPlayer(game, "a", "Ann");
  startGame(game);
  setAim(game, "a", 1);
  bowl(game, "a", { speed: 0.4, curve: 1 });
  const events = run(game, 15, (g) => g.phase === "score");
  assert.ok(events.some((e) => e.kind === "gutter"));
  assert.deepEqual(game.last, { pid: "a", pins: 0, mark: "-", gutter: true });
});

test("a good straight ball into the pocket knocks down most pins", () => {
  let total = 0;
  for (let seed = 0; seed < 20; seed++) {
    const rand = seededRandom(seed);
    const ball = launchBall({ aim: 0.15, speed: 0.7, curve: 0 }, rand);
    const pins = freshRack();
    for (let t = 0; t < 9 && !(ball.gone && pinsSettled(pins)); t += DT) stepThrow(ball, pins, DT, rand, []);
    total += pins.filter((p) => p.state !== "up").length;
  }
  assert.ok(total / 20 >= 8.5, `average ${total / 20} pins`);
});

test("only the first 6 bowl; the others and late joiners watch", () => {
  const game = createGame(5);
  for (let i = 0; i < MAX_BOWLERS + 1; i++) addPlayer(game, `p${i}`, `P${i}`);
  startGame(game);
  assert.equal(game.order.length, MAX_BOWLERS);
  assert.equal(game.players.get(`p${MAX_BOWLERS}`).watching, true);
  addPlayer(game, "late", "Late");
  assert.equal(game.players.get("late").watching, true);
  assert.ok(!game.order.includes("late"));
  backToLobby(game);
  assert.ok([...game.players.values()].every((p) => !p.watching && p.rolls.length === 0));
});

test("a bowler whose phone dropped loses the frame after a while", () => {
  const game = createGame(9);
  addPlayer(game, "a", "Ann");
  addPlayer(game, "b", "Ben");
  startGame(game);
  removePlayer(game, "a"); // mid-game: Ann keeps her place, marked away
  assert.ok(game.players.has("a"));
  const events = run(game, SKIP_AWAY_AFTER + 4, (g) => currentBowler(g).pid === "b");
  assert.ok(events.some((e) => e.kind === "skip" && e.pid === "a"));
  assert.deepEqual(game.players.get("a").rolls, [0, 0]);
  assert.equal(currentBowler(game).pid, "b");
});

test("colours: unique, lobby only", () => {
  const game = createGame(2);
  addPlayer(game, "a", "Ann");
  addPlayer(game, "b", "Ben");
  assert.notEqual(game.players.get("a").color, game.players.get("b").color);
  assert.equal(pickColor(game, "b", game.players.get("a").color), false, "taken");
  assert.equal(pickColor(game, "b", 5), true);
  startGame(game);
  assert.equal(pickColor(game, "b", 6), false, "not mid-game");
});

test("snapshots: full, then deltas that carry the score sheet only when it changes", () => {
  const game = createGame(4);
  addPlayer(game, "a", "Ann");
  startGame(game);
  const lost = new BowlingSnapshotEncoder();
  lost.encode(game, [], 1); // a full snapshot this screen never got
  assert.equal(new BowlingSnapshotDecoder().apply(lost.encode(game, [], 2)), null, "a delta before any full snapshot is ignored");
  const dec = new BowlingSnapshotDecoder();
  const enc2 = new BowlingSnapshotEncoder();
  const full = enc2.encode(game, [], 100);
  assert.equal(full.f, 1);
  const s1 = dec.apply(full);
  assert.equal(s1.players.get("a").name, "Ann");
  assert.equal(s1.pins.length, 10);
  const delta = enc2.encode(game, [], 166);
  assert.equal(delta.f, undefined);
  assert.equal(delta.p, undefined, "nothing changed on the score sheet");
  bowl(game, "a", { speed: 0.8, curve: 0 });
  run(game, 0.5);
  const moving = dec.apply(enc2.encode(game, [], 233));
  assert.equal(moving.phase, "rolling");
  assert.ok(moving.ball.z > 100);
  assert.equal(moving.players.get("a").name, "Ann", "kept from the full snapshot");
  run(game, 15, (g) => g.phase === "score");
  const after = dec.apply(enc2.encode(game, [], 300));
  assert.equal(after.players.get("a").rolls.length, 1, "the new roll came with the change");
  // Blending moves the ball between two snapshots of the same throw.
  const a = { ...moving, ball: { ...moving.ball, z: 100 } }, b = { ...moving, ball: { ...moving.ball, z: 200 } };
  assert.equal(blendBowling(a, b, 0.25).ball.z, 125);
});

test("saving mid-roll and restoring bowls that ball again", () => {
  const game = createGame(11);
  addPlayer(game, "a", "Ann");
  startGame(game);
  bowl(game, "a", { speed: 0.9, curve: 0 });
  run(game, 2.6); // ball among the pins
  const data = JSON.parse(JSON.stringify(serializeGame(game)));
  const back = restoreGame(createGame(), data);
  assert.equal(back.phase, "aim");
  assert.equal(back.pins.filter((p) => p.state === "up").length, 10, "the pins as they were before the ball");
  assert.equal(back.players.get("a").connected, false, "phones count as away until the relay says otherwise");
  assert.equal(back.players.get("a").rolls.length, 0);
});
