// Scribble Rush's rules (games/scribble-rush/sim/): turns, words, guesses, hints, points, the
// drawing and what remote screens are sent of it.
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createGame, addPlayer, removePlayer, setReady, startGame, chooseWord, ink, guess, award, stepGame,
  takeEvents, hintOf, guessPoints, standings, canStart, roundOf, backToLobby,
} from "../../web/js/games/scribble-rush/sim/game.js";
import { createDrawing, applyInk, InkSender, InkReceiver, isBlank, keepDrawing } from "../../web/js/games/scribble-rush/sim/ink.js";
import { PICK_TIME, REVEAL_TIME, ALL_IN_PAUSE, MAX_POINTS, MAX_POINTS_PER_MESSAGE, DROP_GRACE } from "../../web/js/games/scribble-rush/constants.js";
import { shownWord } from "../../web/js/games/scribble-rush/sim/match.js";

const DT = 1 / 60;
const run = (game, seconds) => { for (let t = 0; t < seconds; t += DT) stepGame(game, DT); };

function threePlayers(settings = {}) {
  const game = createGame(42);
  Object.assign(game.settings, settings);
  for (const [pid, name] of [["ada", "Ada"], ["ben", "Ben"], ["cy", "Cy"]]) {
    addPlayer(game, pid, name);
    setReady(game, pid, true);
  }
  return game;
}

test("it needs two players; then everyone draws once a round, in turn", () => {
  const game = createGame(1);
  addPlayer(game, "ada", "Ada");
  assert.equal(canStart(game), false);
  assert.equal(startGame(game), false);
  addPlayer(game, "ben", "Ben");
  assert.equal(startGame(game), true);
  assert.equal(game.phase, "pick");
  assert.equal(game.drawer, "ada");
  assert.deepEqual(game.turns, ["ada", "ben", "ada", "ben"]); // two rounds by default
  assert.deepEqual(game.choices.map((c) => c.level), ["easy", "medium", "hard"]);
  assert.deepEqual(roundOf(game), { n: 1, of: 2 });
});

test("the drawer picks a word; too slow, and the middle one is picked", () => {
  const game = threePlayers();
  startGame(game);
  assert.equal(chooseWord(game, "ben", 0), false, "only the drawer picks");
  run(game, PICK_TIME + 0.1);
  assert.equal(game.phase, "draw");
  assert.equal(game.word, game.choices[1].word);
  assert.equal(game.level, "medium");
});

test("guessing: right scores more the sooner and the earlier you are; close is only a hint", () => {
  const game = threePlayers({ time: 80 });
  startGame(game);
  game.choices[0].word = "elephant";
  chooseWord(game, "ada", 0);
  takeEvents(game);
  assert.equal(guess(game, "ada", "elephant"), null, "the drawer can't guess");
  assert.equal(guess(game, "ben", "elefant"), "close");
  assert.equal(game.feed.at(-1).kind, "close");
  assert.equal(game.feed.at(-1).text, undefined, "a close guess isn't shown to the others");
  assert.equal(guess(game, "ben", "elephant"), null, "too soon after the last guess");
  run(game, 1);
  assert.equal(guess(game, "ben", "Elephant!"), "right");
  run(game, 10);
  assert.equal(guess(game, "cy", "cat"), "wrong");
  assert.equal(game.feed.at(-1).text, "cat");
  run(game, 1);
  assert.equal(guess(game, "cy", "an elephant"), "right");
  const ben = game.players.get("ben"), cy = game.players.get("cy");
  assert.ok(ben.points > cy.points, `${ben.points} > ${cy.points}`);
  assert.equal(guess(game, "ben", "elephant"), null, "already got it");
  // Everyone got it: the turn ends a moment later, and the drawer scores for both.
  run(game, ALL_IN_PAUSE + 0.1);
  assert.equal(game.phase, "reveal");
  const ada = game.players.get("ada");
  assert.equal(ada.points, 80 * 2 + 100);
  const reveal = takeEvents(game).find((e) => e.kind === "reveal");
  assert.equal(reveal.word, "elephant");
  assert.equal(reveal.got, 2);
});

test("points: quick beats slow, first beats second, hard beats easy", () => {
  assert.ok(guessPoints(70, 80, 0, "easy") > guessPoints(20, 80, 0, "easy"));
  assert.ok(guessPoints(40, 80, 0, "easy") > guessPoints(40, 80, 1, "easy"));
  assert.ok(guessPoints(40, 80, 3, "hard") > guessPoints(40, 80, 3, "easy"));
  assert.equal(guessPoints(0, 80, 5, "easy"), 50);
  assert.equal(guessPoints(80, 80, 0, "easy") % 5, 0);
});

test("hints show a letter at half time and another at three quarters, never the whole word", () => {
  const game = threePlayers({ time: 60 });
  startGame(game);
  game.choices[1].word = "lighthouse";
  chooseWord(game, "ada", 1);
  assert.deepEqual(hintOf(game), Array(10).fill(""));
  run(game, 30.1);
  assert.equal(hintOf(game).filter(Boolean).length, 1);
  run(game, 15.1);
  assert.equal(hintOf(game).filter(Boolean).length, 2);
  // A short word gets one hint at most; gaps always show.
  const g2 = threePlayers({ time: 60 });
  startGame(g2);
  g2.choices[0].word = "ice cream";
  chooseWord(g2, "ada", 0);
  assert.equal(hintOf(g2)[3], " ");
  const cat = threePlayers({ time: 60 });
  startGame(cat);
  cat.choices[0].word = "cat";
  chooseWord(cat, "ada", 0);
  run(cat, 59);
  assert.equal(hintOf(cat).filter(Boolean).length, 1);
});

test("time runs out: the word is shown, and the next player draws", () => {
  const game = threePlayers({ time: 60, rounds: 1 });
  startGame(game);
  chooseWord(game, "ada", 2);
  run(game, 60.1);
  assert.equal(game.phase, "reveal");
  assert.equal(game.players.get("ada").points, 0);
  run(game, REVEAL_TIME + 0.1);
  assert.equal(game.phase, "pick");
  assert.equal(game.drawer, "ben");
});

test("a whole game ends in the results, best score first", () => {
  const game = threePlayers({ time: 60, rounds: 1 });
  startGame(game);
  for (let turn = 0; turn < 3; turn++) {
    chooseWord(game, game.drawer, 0);
    const word = shownWord(game.word);
    const others = ["ada", "ben", "cy"].filter((p) => p !== game.drawer);
    run(game, 5);
    guess(game, others[0], word);
    run(game, 60);
    run(game, REVEAL_TIME + 0.1);
  }
  assert.equal(game.phase, "results");
  const order = standings(game);
  assert.equal(order.length, 3);
  assert.ok(order[0].score >= order[1].score && order[1].score >= order[2].score);
  assert.equal(takeEvents(game).at(-1).kind, "gameOver");
  backToLobby(game);
  assert.equal(game.phase, "lobby");
});

test("shout mode: the drawer taps who got it; typed guesses don't count", () => {
  const game = threePlayers({ mode: "shout" });
  startGame(game);
  chooseWord(game, "ada", 0);
  assert.equal(guess(game, "ben", shownWord(game.word)), null);
  assert.equal(award(game, "ben", "cy"), false, "only the drawer awards");
  assert.equal(award(game, "ada", "ada"), false);
  assert.equal(award(game, "ada", "cy"), true);
  assert.equal(award(game, "ada", "cy"), false, "only once");
  assert.ok(game.players.get("cy").points > 0);
});

test("a drawer who leaves ends the turn without points; a game with one player left ends", () => {
  const game = threePlayers({ rounds: 1 });
  startGame(game);
  chooseWord(game, "ada", 0);
  // A phone that drops off the wifi for a moment and comes back keeps drawing.
  removePlayer(game, "ada");
  run(game, DROP_GRACE - 1);
  addPlayer(game, "ada", "Ada");
  run(game, 2);
  assert.equal(game.phase, "draw");
  removePlayer(game, "ada");
  run(game, DROP_GRACE + 0.1);
  assert.equal(game.phase, "reveal");
  run(game, REVEAL_TIME + 0.1);
  assert.equal(game.drawer, "ben");
  removePlayer(game, "cy");
  run(game, DROP_GRACE + 0.1);
  run(game, REVEAL_TIME + 0.1);
  assert.equal(game.phase, "results");
});

test("a reloaded host page starts the turn again, and waits for the phones to come back", async () => {
  const { serializeGame, restoreGame } = await import("../../web/js/games/scribble-rush/resume.js");
  const game = threePlayers({ rounds: 1 });
  startGame(game);
  chooseWord(game, "ada", 0);
  game.players.get("ben").score = 120;
  const copy = createGame(5);
  restoreGame(copy, JSON.parse(JSON.stringify(serializeGame(game))));
  assert.equal(copy.phase, "pick");
  assert.equal(copy.drawer, "ada");
  assert.equal(copy.players.get("ben").score, 120);
  for (const pid of ["ada", "ben", "cy"]) addPlayer(copy, pid, pid);
  run(copy, DROP_GRACE + 1);
  assert.equal(copy.phase, "pick");
});

test("ink: lines grow message by message, fills and clears are kept, undo steps back", () => {
  const d = createDrawing();
  assert.ok(isBlank(d));
  applyInk(d, { n: 1, b: true, c: 0, s: 1, p: [10, 10, 20, 20] });
  applyInk(d, { n: 1, c: 0, s: 1, p: [30, 25, 2000, -5] }); // clamped to the paper
  assert.equal(d.ops.length, 1);
  assert.deepEqual(d.ops[0].p, [10, 10, 20, 20, 30, 25, 1000, 0]);
  applyInk(d, { f: [500, 300], c: 4 });
  applyInk(d, { n: 2, b: true, c: 2, s: 3, p: [1, 1] });
  assert.equal(d.ops.length, 3);
  applyInk(d, { x: 1 });
  assert.ok(isBlank(d));
  assert.equal(applyInk(d, { x: 1 }), false, "clearing a clear sheet does nothing");
  applyInk(d, { u: 1 });
  assert.equal(isBlank(d), false);
  assert.equal(keepDrawing(d).length, 3);
  // Too many points from one message, or in all, are cut off.
  const big = createDrawing();
  applyInk(big, { n: 1, b: true, c: 0, s: 0, p: Array(1000).fill(5) });
  assert.equal(big.ops[0].p.length, MAX_POINTS_PER_MESSAGE * 2);
  for (let i = 0; i < 400; i++) applyInk(big, { n: 1, c: 0, s: 0, p: Array(240).fill(5) });
  assert.equal(big.points, MAX_POINTS);
});

test("only the drawer's ink counts, and only while drawing", () => {
  const game = threePlayers();
  startGame(game);
  assert.equal(ink(game, "ada", { n: 1, b: true, p: [1, 1] }), false, "not before the word is picked");
  chooseWord(game, "ada", 0);
  assert.equal(ink(game, "ben", { n: 1, b: true, p: [1, 1] }), false);
  assert.equal(ink(game, "ada", { n: 1, b: true, p: [1, 1] }), true);
});

test("remote screens get the whole drawing once, then only what's new, and all of it after an undo", () => {
  const d = createDrawing();
  const sender = new InkSender(), receiver = new InkReceiver();
  const sync = (full) => receiver.apply(sender.take(d, 7, full));
  applyInk(d, { n: 1, b: true, c: 3, s: 2, p: [1, 2, 3, 4] });
  const first = sender.take(d, 7);
  assert.ok(first.all);
  receiver.apply(first);
  assert.equal(sender.take(d, 7), null, "nothing new");
  applyInk(d, { n: 1, c: 3, s: 2, p: [5, 6] });
  applyInk(d, { f: [9, 9], c: 1 });
  const delta = sender.take(d, 7);
  assert.deepEqual(delta.more, [5, 6]);
  assert.equal(delta.add.length, 1);
  receiver.apply(delta);
  assert.deepEqual(receiver.drawing.ops, d.ops);
  applyInk(d, { u: 1 });
  const after = sender.take(d, 7);
  assert.ok(after.all, "an undo sends it all");
  receiver.apply(after);
  assert.deepEqual(receiver.drawing.ops, d.ops);
  // A new turn's drawing is sent whole too.
  const d2 = createDrawing();
  applyInk(d2, { n: 1, b: true, p: [1, 1] });
  assert.ok(sender.take(d2, 8).all);
  sync(true);
});
