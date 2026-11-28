// Strike Night's rules: who is bowling, the phases of each turn, and everyone's score sheet.
// Pure simulation (no DOM). It runs only on the host; remote screens get snapshots of it.
//
// Phases:  lobby → intro ("Sam's turn") → aim → rolling → score ("STRIKE!") → …
//          … → aim (second ball, same bowler) or intro (next bowler) … → results
// Each bowler bowls a whole frame (one or two balls, up to three in the last frame), then the
// next bowler goes.
//
// The ball and pins move in a real 3D physics world (sim/lane-physics.js), attached with
// attachPhysics() once the engine has loaded. It's kept out of the game's own fields, so the game
// stays plain data that can be saved and sent to remote screens.
import { COLORS } from "../../../sim/constants.js";
import { seededRandom } from "../../../sim/random.js";
import {
  MAX_BOWLERS, FRAME_CHOICES, INTRO_TIME, RESULT_TIME, SKIP_AWAY_AFTER,
  AFTER_PIT_MIN, AFTER_PIT_MAX, MAX_ROLL_TIME,
} from "../constants.js";
import { nextBall, scoreFrames, totalScore } from "../scoring.js";
import { freshRack, sweep, standingPins } from "./rack.js";

export function createGame(seed = Math.floor(Math.random() * 2 ** 31)) {
  const game = {
    phase: "lobby",
    timer: 0, // seconds in this phase
    players: new Map(), // pid → bowler
    order: [], // the pids bowling this game, in turn order
    turn: 0, // whose turn: an index into order
    turnFrame: 1, // the frame the current bowler is on
    aim: 0, // the current bowler's aim, -1…1
    charge: null, // a keyboard bowler's power meter 0…1 while they hold ↑ (for drawing)
    ball: null,
    pins: freshRack(),
    rack: 0, // goes up each time the pins are set up afresh
    upAtThrow: 10, // pins standing when the ball was let go
    last: null, // the latest throw: { pid, pins, mark, gutter }
    settings: { frames: FRAME_CHOICES[0] },
    seed, // with `throws`, makes each throw's random wobble repeatable
    throws: 0,
    rev: 0, // goes up whenever the score sheet or line-up changes (remote screens get it only then)
    afterPit: 0,
    events: [],
  };
  Object.defineProperty(game, "phys", { value: null, writable: true, enumerable: false });
  return game;
}

// Gives the game its physics world (see lane-physics.js). Until then nobody can bowl.
export function attachPhysics(game, phys) {
  game.phys = phys;
  phys.setPins(game.pins);
}

// Sets up the deck: all ten pins, or the standing ones after sweeping the rest away.
function setRack(game, fresh) {
  if (fresh) {
    game.pins = freshRack();
    game.rack++;
  } else {
    sweep(game.pins);
  }
  game.phys?.setPins(game.pins);
  game.events.push({ kind: "rack", fresh }); // the pinsetter's turn (for its sound)
}

// ---------- Players ----------

// Adds a bowler, or welcomes one back. Returns true if they're new. Anyone who joins once the
// game has started watches it and bowls in the next one.
export function addPlayer(game, pid, name, kind = "phone") {
  const known = game.players.get(pid);
  if (known) {
    known.name = name;
    known.connected = true;
    known.away = 0;
    game.rev++;
    return false;
  }
  const used = new Set([...game.players.values()].map((p) => p.color));
  let color = 0;
  while (used.has(color) && color < COLORS.length - 1) color++;
  game.players.set(pid, {
    pid, name, kind, color, ready: false, connected: true,
    rolls: [], aim: 0, watching: game.phase !== "lobby", away: 0,
  });
  game.rev++;
  return true;
}

// In the lobby a player who leaves is gone; mid-game they keep their place in case they come back.
export function removePlayer(game, pid) {
  const p = game.players.get(pid);
  if (!p) return;
  if (game.phase === "lobby") game.players.delete(pid);
  else p.connected = false;
  game.rev++;
}

export function takenColors(game, pid) {
  return [...game.players.values()].filter((p) => p.pid !== pid).map((p) => p.color);
}

// A player asks for a colour (lobby only, and not one someone else has). True if it changed.
export function pickColor(game, pid, color) {
  const p = game.players.get(pid);
  if (!p || game.phase !== "lobby" || p.ready) return false;
  if (!Number.isInteger(color) || color < 0 || color >= COLORS.length || color === p.color) return false;
  if (takenColors(game, pid).includes(color)) return false;
  p.color = color;
  game.rev++;
  return true;
}

export function setReady(game, pid, on) {
  const p = game.players.get(pid);
  if (!p || game.phase !== "lobby") return false;
  p.ready = !!on;
  game.rev++;
  return true;
}

// Phone players who need to tap READY (keyboard players don't).
export function readyCount(game, isPhone) {
  const list = [...game.players.values()].filter((p) => p.connected && isPhone(p.pid));
  return { ready: list.filter((p) => p.ready).length, total: list.length };
}

export const currentBowler = (game) => game.players.get(game.order[game.turn]) ?? null;
export const isBowling = (game) => game.phase !== "lobby" && game.phase !== "results";

// Bowlers by score, best first (ties keep turn order).
export function standings(game) {
  return game.order
    .map((pid) => game.players.get(pid))
    .filter(Boolean)
    .map((p, i) => ({ p, i, total: totalScore(p.rolls, game.settings.frames) }))
    .sort((a, b) => b.total - a.total || a.i - b.i)
    .map((x) => x.p);
}

// ---------- The game ----------

export function startGame(game) {
  if (game.phase !== "lobby" && game.phase !== "results") return false;
  const bowlers = [...game.players.values()].filter((p) => p.connected).slice(0, MAX_BOWLERS);
  if (!bowlers.length) return false;
  game.order = bowlers.map((p) => p.pid);
  for (const p of game.players.values()) {
    p.rolls = [];
    p.watching = !game.order.includes(p.pid);
  }
  game.turn = 0;
  game.last = null;
  startTurn(game);
  return true;
}

export function backToLobby(game) {
  game.phase = "lobby";
  game.timer = 0;
  game.order = [];
  game.ball = null;
  game.charge = null;
  game.last = null;
  game.phys?.endThrow();
  setRack(game, true);
  for (const [pid, p] of game.players) {
    if (!p.connected) { game.players.delete(pid); continue; }
    p.rolls = [];
    p.ready = false;
    p.watching = false;
  }
  game.rev++;
}

function startTurn(game) {
  const bowler = currentBowler(game);
  game.turnFrame = nextBall(bowler.rolls, game.settings.frames).frame;
  setRack(game, true);
  game.ball = null;
  game.aim = bowler.aim;
  bowler.away = 0;
  setPhase(game, "intro");
  game.events.push({ kind: "turn", pid: bowler.pid, frame: game.turnFrame });
  game.rev++;
}

function setPhase(game, phase) {
  game.phase = phase;
  game.timer = 0;
}

// The current bowler moves their aim (-1…1). Only before they bowl.
export function setAim(game, pid, aim) {
  const bowler = currentBowler(game);
  if (!bowler || bowler.pid !== pid || (game.phase !== "intro" && game.phase !== "aim")) return false;
  game.aim = Math.max(-1, Math.min(1, aim));
  bowler.aim = game.aim;
  return true;
}

// The current bowler lets go: speed 0…1, curve -1…1. They can bowl during the intro, too.
export function bowl(game, pid, { speed, curve }) {
  const bowler = currentBowler(game);
  if (!bowler || bowler.pid !== pid || (game.phase !== "intro" && game.phase !== "aim") || !game.phys) return false;
  game.throws++;
  game.phys.setPins(game.pins);
  game.ball = game.phys.launch({ aim: game.aim, speed, curve }, seededRandom(game.seed + game.throws * 7919));
  game.ball.pid = pid;
  game.upAtThrow = standingPins(game.pins).length;
  game.pinsAtThrow = game.pins.map((p) => ({ ...p, q: [...p.q] })); // so a reloaded host can bowl this ball again
  game.fullRack = game.upAtThrow === 10;
  game.afterPit = 0;
  game.charge = null;
  setPhase(game, "rolling");
  game.events.push({ kind: "release", pid, speed });
  return true;
}

// One fixed step (1/60 s). Things that happen (here, or in bowl() and startGame() between steps)
// pile up in game.events until takeEvents() collects them.
export function stepGame(game, dt) {
  game.timer += dt;
  const bowler = currentBowler(game);
  switch (game.phase) {
    case "intro":
      if (game.timer >= INTRO_TIME) setPhase(game, "aim");
      // falls through: a bowler whose phone dropped can lose their turn during the intro too
    case "aim":
      bowler.away = bowler.connected ? 0 : bowler.away + dt;
      if (bowler.away >= SKIP_AWAY_AFTER) skipFrame(game, bowler);
      break;
    case "rolling": {
      game.phys.step(game.ball, game.pins, dt, game.events);
      if (game.ball.gone) game.afterPit += dt;
      const settled = game.afterPit >= AFTER_PIT_MIN && game.phys.settled();
      if (settled || game.afterPit >= AFTER_PIT_MAX || game.timer >= MAX_ROLL_TIME) finishThrow(game, bowler);
      break;
    }
    case "score":
      if (game.timer >= RESULT_TIME) nextUp(game, bowler);
      break;
  }
}

export const takeEvents = (game) => game.events.splice(0);

// The ball has dropped and the pins are still: count them and write it on the score sheet.
function finishThrow(game, bowler) {
  game.phys.endThrow();
  const down = game.upAtThrow - standingPins(game.pins).length;
  bowler.rolls.push(down);
  const frame = scoreFrames(bowler.rolls, game.settings.frames).at(-1);
  const mark = frame.marks.at(-1);
  game.last = { pid: bowler.pid, pins: down, mark, gutter: !!game.ball.gutter && down === 0 };
  game.events.push({ kind: "result", ...game.last });
  game.rev++;
  setPhase(game, "score");
}

// A bowler who has been away too long scores nothing for the rest of this frame.
function skipFrame(game, bowler) {
  const frames = game.settings.frames;
  for (let guard = 0; guard < 3; guard++) {
    const nb = nextBall(bowler.rolls, frames);
    if (nb.done || nb.frame !== game.turnFrame) break;
    bowler.rolls.push(0);
  }
  game.last = { pid: bowler.pid, pins: 0, mark: "skip", gutter: false };
  game.events.push({ kind: "skip", pid: bowler.pid });
  game.rev++;
  setPhase(game, "score");
}

// After the score banner: the same bowler's next ball, the next bowler, or the end of the game.
function nextUp(game, bowler) {
  const frames = game.settings.frames;
  const nb = nextBall(bowler.rolls, frames);
  if (!nb.done && nb.frame === game.turnFrame) {
    setRack(game, nb.freshRack);
    game.ball = null;
    setPhase(game, "aim");
    game.events.push({ kind: "nextBall", pid: bowler.pid });
    return;
  }
  const allDone = game.order.every((pid) => nextBall(game.players.get(pid).rolls, frames).done);
  if (allDone) {
    game.ball = null;
    setPhase(game, "results");
    game.events.push({ kind: "gameOver" });
    game.rev++;
    return;
  }
  game.turn = (game.turn + 1) % game.order.length;
  startTurn(game);
}
