// Captions for sound cues: the words each game gives for the sounds it plays.
import { test } from "node:test";
import assert from "node:assert/strict";
import { GameAudio } from "../../web/js/render/audio.js";
import { BowlingAudio } from "../../web/js/games/strike-night/render/audio.js";

test("Tilt Racers: countdown beeps, GO, laps and the finish, with who it was", () => {
  const audio = new GameAudio(); // never unlocked: captions don't need sound
  const race = { phase: "countdown", countdown: 2.5, cars: new Map([["a", { name: "Ada" }]]) };
  assert.deepEqual(audio.cues(race), ["Beep 3"]);
  assert.deepEqual(audio.cues(race), [], "the same beep isn't repeated every frame");
  race.countdown = 1.5;
  assert.deepEqual(audio.cues(race), ["Beep 2"]);
  race.phase = "racing";
  assert.deepEqual(audio.cues(race), ["GO horn"]);
  assert.deepEqual(audio.cues(race, [{ kind: "lap", pid: "a" }, { kind: "bump", pid: "a", other: "b" }]), ["Lap chime: Ada", "Thud"]);
  assert.deepEqual(audio.cues(race, [{ kind: "itemUse", pid: "a", item: "rocket" }, { kind: "finish", pid: "a", place: 1 }]),
    ["Rocket launch: Ada", "Victory fanfare: Ada"]);
});

test("Strike Night: turns, the ball, pins and the result", () => {
  const audio = new BowlingAudio();
  const game = { players: new Map([["s", { name: "Sam" }]]) };
  assert.deepEqual(audio.cues(game, [{ kind: "turn", pid: "s" }]), ["Ding: Sam's turn"]);
  assert.deepEqual(audio.cues(game, [{ kind: "release", pid: "s" }]), ["Ball rumbles down the lane"]);
  const crash = [1, 2, 3, 5].map((n) => ({ kind: "pin", n, power: 0.5 }));
  assert.deepEqual(audio.cues(game, crash), ["Pins crash (4)"]);
  assert.deepEqual(audio.cues(game, [{ kind: "result", mark: "X", pins: 10 }]), ["Strike fanfare"]);
  assert.deepEqual(audio.cues(game, [{ kind: "gutter" }, { kind: "result", mark: "-", pins: 0 }]), ["Gutter clunk", "Sad slide down"]);
  assert.deepEqual(audio.cues(game, [{ kind: "impact", power: 0.8 }, { kind: "clack", a: "pin", b: "pin", power: 0.4 }]), ["Ball smashes into the pins"]);
  assert.deepEqual(audio.cues(game, [{ kind: "rack", fresh: false }]), ["Pinsetter sweeps the deck"]);
  assert.deepEqual(audio.cues(game, [{ kind: "rack", fresh: true }]), ["Pinsetter sets a new rack"]);
});
