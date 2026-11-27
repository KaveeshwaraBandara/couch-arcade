// Ten-pin bowling scoring: strikes, spares and the 10th frame.
import { test } from "node:test";
import assert from "node:assert/strict";
import { scoreFrames, totalScore, nextBall, pinsStanding } from "../../web/js/games/strike-night/scoring.js";

const totals = (rolls) => scoreFrames(rolls).map((f) => f.total);

test("a perfect game is 300", () => {
  const rolls = Array(12).fill(10);
  assert.equal(totalScore(rolls), 300);
  assert.deepEqual(totals(rolls), [30, 60, 90, 120, 150, 180, 210, 240, 270, 300]);
  assert.deepEqual(scoreFrames(rolls)[9].marks, ["X", "X", "X"]);
  assert.equal(nextBall(rolls).done, true);
});

test("all gutter balls is 0, and the game ends after 20 balls", () => {
  const rolls = Array(20).fill(0);
  assert.equal(totalScore(rolls), 0);
  assert.equal(nextBall(rolls).done, true);
  assert.deepEqual(scoreFrames(rolls)[0].marks, ["-", "-"]);
  assert.equal(nextBall(rolls.slice(0, 19)).done, false);
});

test("all spares of 5 with a final 5 is 150", () => {
  const rolls = Array(21).fill(5);
  assert.equal(totalScore(rolls), 150);
  assert.deepEqual(scoreFrames(rolls)[0].marks, ["5", "/"]);
  assert.deepEqual(scoreFrames(rolls)[9].marks, ["5", "/", "5"]);
});

test("a strike counts the next two balls; a spare counts the next one", () => {
  assert.deepEqual(totals([10, 3, 4]), [17, 24]);
  assert.deepEqual(totals([7, 3, 4, 2]), [14, 20]);
  // Waiting for bonus balls: no total yet, and nothing after it either.
  assert.deepEqual(totals([10, 3]), [null, null]);
  assert.deepEqual(totals([7, 3]), [null]);
  assert.deepEqual(totals([10, 10, 10, 10]), [30, 60, null, null]);
  assert.equal(totalScore([10, 10, 10, 10]), 60);
});

test("a typical game", () => {
  // X | 7/ | 9- | X | -8 | 8/ | -6 | X | X | X81
  const rolls = [10, 7, 3, 9, 0, 10, 0, 8, 8, 2, 0, 6, 10, 10, 10, 8, 1];
  assert.deepEqual(totals(rolls), [20, 39, 48, 66, 74, 84, 90, 120, 148, 167]);
  assert.equal(totalScore(rolls), 167);
});

test("the 10th frame: extra balls only after a strike or spare", () => {
  const nine = Array(18).fill(0);
  assert.deepEqual(nextBall([...nine, 3, 4]), { frame: 10, ball: 2, freshRack: false, done: true });
  assert.equal(nextBall([...nine, 3, 6]).done, true, "open 10th: done after two balls");
  assert.deepEqual(nextBall([...nine, 3, 7]), { frame: 10, ball: 3, freshRack: true, done: false });
  assert.deepEqual(nextBall([...nine, 10]), { frame: 10, ball: 2, freshRack: true, done: false });
  assert.deepEqual(nextBall([...nine, 10, 4]), { frame: 10, ball: 3, freshRack: false, done: false });
  assert.deepEqual(nextBall([...nine, 10, 10]), { frame: 10, ball: 3, freshRack: true, done: false });
  assert.equal(pinsStanding([...nine, 10, 4]), 6, "after X then 4, six pins are left for the last ball");
  assert.deepEqual(scoreFrames([...nine, 10, 4, 6]).at(-1).marks, ["X", "4", "/"]);
  assert.equal(totalScore([...nine, 10, 4, 6]), 20);
});

test("next ball within frames 1-9", () => {
  assert.deepEqual(nextBall([]), { frame: 1, ball: 1, freshRack: true, done: false });
  assert.deepEqual(nextBall([4]), { frame: 1, ball: 2, freshRack: false, done: false });
  assert.deepEqual(nextBall([4, 3]), { frame: 2, ball: 1, freshRack: true, done: false });
  assert.deepEqual(nextBall([10]), { frame: 2, ball: 1, freshRack: true, done: false });
  assert.equal(pinsStanding([4]), 6);
  assert.equal(pinsStanding([]), 10);
});

test("a quick 5-frame game: the 5th frame works like the 10th", () => {
  assert.equal(totalScore(Array(7).fill(10), 5), 150);
  assert.equal(nextBall(Array(7).fill(10), 5).done, true);
  assert.deepEqual(nextBall([3, 4, 3, 4, 3, 4, 3, 4], 5), { frame: 5, ball: 1, freshRack: true, done: false });
  assert.deepEqual(nextBall([3, 4, 3, 4, 3, 4, 3, 4, 10], 5), { frame: 5, ball: 2, freshRack: true, done: false });
  assert.deepEqual(scoreFrames([0, 0, 0, 0, 0, 0, 0, 0, 10, 10, 10], 5).at(-1).marks, ["X", "X", "X"]);
});
