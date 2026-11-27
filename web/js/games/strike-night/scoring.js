// Ten-pin bowling scoring, from the list of how many pins each ball knocked down.
// Pure functions, unit-tested in tests/unit/bowling-scoring.test.js.
//
//   strike  all 10 with the first ball of a frame: 10 + the next two balls
//   spare   all 10 with two balls: 10 + the next ball
//   open    fewer than 10: just the pins
//   10th frame: a strike or spare earns extra balls (up to three balls in that frame)
//
// A quick game has fewer frames; its last frame works like the 10th.

export const FRAMES = 10;

// Splits rolls into frames and scores them. Each frame: { rolls, marks, total } where total is the
// running score up to that frame, or null while it's still waiting for bonus balls.
export function scoreFrames(rolls, frames = FRAMES) {
  const out = [];
  let i = 0;
  let running = 0;
  for (let f = 1; f <= frames && i < rolls.length; f++) {
    const a = rolls[i], b = rolls[i + 1], c = rolls[i + 2];
    let frameRolls, value = null, next;
    if (f < frames) {
      if (a === 10) {
        frameRolls = [a];
        value = b !== undefined && c !== undefined ? 10 + b + c : null;
        next = i + 1;
      } else {
        frameRolls = b === undefined ? [a] : [a, b];
        if (b !== undefined) value = a + b === 10 ? (c !== undefined ? 10 + c : null) : a + b;
        next = i + 2;
      }
    } else {
      frameRolls = rolls.slice(i, i + 3);
      const needThird = a === 10 || (b !== undefined && a + b === 10);
      const complete = frameRolls.length === (needThird ? 3 : 2);
      value = complete ? frameRolls.reduce((s, r) => s + r, 0) : null;
      next = i + 3;
    }
    const known = value !== null && out.every((fr) => fr.total !== null);
    if (known) running += value;
    out.push({ rolls: frameRolls, marks: marksFor(f === frames, frameRolls), total: known ? running : null });
    i = next;
  }
  return out;
}

// How each ball is written on a scoresheet: "X" strike, "/" spare, "-" a miss, else the number.
function marksFor(isLast, r) {
  const show = (n) => (n === 0 ? "-" : String(n));
  if (!isLast) {
    if (r[0] === 10) return ["X"];
    return r.map((n, k) => (k === 1 && r[0] + n === 10 ? "/" : show(n)));
  }
  // The last frame: each ball is a strike if it faces a fresh rack and takes all 10.
  const marks = [];
  let standing = 10;
  for (const n of r) {
    if (standing === 10 && n === 10) { marks.push("X"); standing = 10; continue; }
    if (n === standing) { marks.push("/"); standing = 10; continue; }
    marks.push(show(n));
    standing = standing - n;
  }
  return marks;
}

// The running total (frames still waiting for bonus balls count only what's known so far).
export function totalScore(rolls, frames = FRAMES) {
  let last = 0;
  for (const f of scoreFrames(rolls, frames)) if (f.total !== null) last = f.total;
  return last;
}

// Which ball comes next: { frame, ball, freshRack, done }. freshRack = all ten pins set up.
export function nextBall(rolls, frames = FRAMES) {
  let i = 0;
  for (let f = 1; f < frames; f++) {
    if (i >= rolls.length) return { frame: f, ball: 1, freshRack: true, done: false };
    if (rolls[i] === 10) { i += 1; continue; }
    if (i + 1 >= rolls.length) return { frame: f, ball: 2, freshRack: false, done: false };
    i += 2;
  }
  const r = rolls.slice(i);
  if (r.length === 0) return { frame: frames, ball: 1, freshRack: true, done: false };
  if (r.length === 1) return { frame: frames, ball: 2, freshRack: r[0] === 10, done: false };
  if (r.length === 2) {
    if (r[0] === 10) return { frame: frames, ball: 3, freshRack: r[1] === 10, done: false };
    if (r[0] + r[1] === 10) return { frame: frames, ball: 3, freshRack: true, done: false };
  }
  return { frame: frames, ball: Math.min(3, r.length), freshRack: false, done: true };
}

// The most pins the next ball can knock down (to sanity-check a roll).
export function pinsStanding(rolls, frames = FRAMES) {
  const nb = nextBall(rolls, frames);
  if (nb.done) return 0;
  if (nb.freshRack) return 10;
  return 10 - rolls[rolls.length - 1];
}
