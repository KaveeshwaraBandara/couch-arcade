// Lagoon Links' rules: who's playing, the holes, strokes and the scorecard. Pure simulation (no
// DOM); it runs only on the host, and remote screens get snapshots of it.
//
// Phases:  lobby → intro (fly over the hole: "Hole 3 · Par 3") → play → scorecard → intro …
//          … → results (after the last hole)
// Everyone plays each hole at the same time, from the same tee; the balls roll through each other.
// A hole ends when every ball is in (or picked up after six putts), or when the hole's clock runs
// out. Lowest total wins.
import { COLORS } from "../../../sim/constants.js";
import { seededRandom } from "../../../sim/random.js";
import {
  MAX_PLAYERS, MAX_STROKES, PICKUP_SCORE, WATER_PENALTY, WATER_BACK, INTRO_TIME, SCORECARD_TIME,
  HOLES_CHOICES, HOLE_TIME_CHOICES, BOT_CHOICES, HURRY_AT,
} from "../constants.js";
import { HOLES } from "../holes.js";
import { buildHole, aimHint } from "./course.js";
import { createBall, putt, stepBall } from "./ball.js";
import { createBrain, think } from "./bots.js";

const BOT_NAMES = ["Coco", "Reef", "Sunny", "Kai", "Mango", "Pebble", "Skipper"];
const built = new Map(); // hole number → the built hole (the plans never change)

export function holeAt(n) {
  if (!built.has(n)) built.set(n, buildHole(HOLES[n]));
  return built.get(n);
}

// Which of the nine holes a game of `count` plays: all nine, or a spread from easy to hard.
export function holeList(count) {
  if (count >= HOLES.length) return HOLES.map((_, i) => i);
  if (count === 6) return [0, 1, 2, 3, 6, 8];
  return [0, 3, 8].slice(0, count);
}

export function createGame(seed = Math.floor(Math.random() * 2 ** 31)) {
  return {
    phase: "lobby",
    timer: 0, // seconds in this phase
    holeTime: 0, // the hole's clock (moving parts follow it); starts with the intro
    holes: holeList(HOLES_CHOICES[0]), // hole numbers in this game
    index: 0, // which of them is being played
    players: new Map(), // pid → { pid, name, kind, color, ready, connected, watching, scores, aim, ball, strokes, done, brain? }
    order: [],
    settings: { holes: HOLES_CHOICES[0], bots: BOT_CHOICES[0], skill: "normal", time: HOLE_TIME_CHOICES[0] },
    seed,
    rand: seededRandom(seed),
    rev: 0, // goes up when the line-up or the scores change (remote screens get them only then)
    events: [],
    hurried: false,
  };
}

export const currentHole = (game) => holeAt(game.holes[game.index] ?? 0);
export const holeNumber = (game) => game.index + 1;

// ---------- Players ----------

export function addPlayer(game, pid, name, kind = "phone") {
  const known = game.players.get(pid);
  if (known) {
    known.name = name;
    known.connected = true;
    game.rev++;
    return false;
  }
  const used = new Set([...game.players.values()].map((p) => p.color));
  let color = 0;
  while (used.has(color) && color < COLORS.length - 1) color++;
  game.players.set(pid, {
    pid, name, kind, color, ready: false, connected: true,
    watching: game.phase !== "lobby", scores: [], aim: 0, ball: null, strokes: 0, done: false,
  });
  game.rev++;
  return true;
}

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

export function readyCount(game, isPhone) {
  const list = [...game.players.values()].filter((p) => p.connected && isPhone(p.pid));
  return { ready: list.filter((p) => p.ready).length, total: list.length };
}

export const isPlaying = (game) => game.phase === "intro" || game.phase === "play";
export const inGame = (game, pid) => game.order.includes(pid);

// A player's total so far, and against par.
export function totals(game, p) {
  let strokes = 0, par = 0;
  p.scores.forEach((s, i) => {
    if (s == null) return;
    strokes += s;
    par += holeAt(game.holes[i]).par;
  });
  return { strokes, par, toPar: strokes - par };
}

// Everyone in the game, best (fewest strokes) first.
export function standings(game) {
  return game.order
    .map((pid) => game.players.get(pid))
    .filter(Boolean)
    .sort((a, b) => totals(game, a).strokes - totals(game, b).strokes || bestHole(a) - bestHole(b));
}
const bestHole = (p) => Math.min(99, ...p.scores.filter((s) => s != null));

// ---------- Aiming and putting ----------

// Where a player is aiming (radians, 0 = north/away, clockwise). Phones send it as they line up.
export function setAim(game, pid, angle) {
  const p = game.players.get(pid);
  if (!p || p.kind === "bot" || !Number.isFinite(angle)) return;
  p.aim = angle;
}

// A putt: `angle` as above, `power` 0..1. Only when it's this player's ball to hit.
export function setPutt(game, pid, angle, power) {
  const p = game.players.get(pid);
  if (!p || game.phase !== "play" || !canPutt(p)) return false;
  if (Number.isFinite(angle)) p.aim = angle;
  hit(game, p, p.aim, Math.max(0, Math.min(1, Number(power) || 0)));
  return true;
}

export const canPutt = (p) => !!p.ball && !p.done && p.ball.state === "rest" && p.strokes < MAX_STROKES;

function hit(game, p, angle, power) {
  putt(p.ball, angle, power);
  p.strokes++;
  p.lastPower = power;
  game.events.push({ kind: "putt", pid: p.pid, power, strokes: p.strokes });
}

// ---------- The game ----------

export function startGame(game) {
  if (game.phase !== "lobby" && game.phase !== "results") return false;
  for (const [pid, p] of game.players) {
    if (p.kind === "bot" || !p.connected) game.players.delete(pid);
  }
  const people = [...game.players.values()].slice(0, MAX_PLAYERS);
  const bots = Math.max(0, Math.min(game.settings.bots, MAX_PLAYERS - people.length, BOT_NAMES.length));
  const used = new Set(people.map((p) => p.color));
  for (let i = 0; i < bots; i++) {
    let color = 0;
    while (used.has(color)) color++;
    used.add(color);
    const pid = `bot${i + 1}`;
    game.players.set(pid, {
      pid, name: BOT_NAMES[i], kind: "bot", color, ready: true, connected: true, watching: false,
      scores: [], aim: 0, ball: null, strokes: 0, done: false, brain: null,
    });
  }
  game.order = [...game.players.keys()];
  for (const p of game.players.values()) { p.scores = []; p.watching = false; }
  game.holes = holeList(game.settings.holes);
  game.index = 0;
  game.rand = seededRandom(game.seed);
  beginHole(game);
  game.rev++;
  return true;
}

// Everyone back on the tee of the current hole, for the fly-over.
export function beginHole(game) {
  const hole = currentHole(game);
  game.phase = "intro";
  game.timer = 0;
  game.holeTime = 0;
  game.hurried = false;
  for (const pid of game.order) {
    const p = game.players.get(pid);
    if (!p) continue;
    p.ball = createBall(hole.tee.x, hole.tee.z);
    p.strokes = 0;
    p.done = false;
    p.aim = aimHint(hole, hole.tee.x, hole.tee.z);
    if (p.kind === "bot") p.brain = createBrain(game.settings.skill);
  }
  game.events.push({ kind: "intro", hole: game.index });
  game.rev++;
}

export function backToLobby(game) {
  game.phase = "lobby";
  game.timer = 0;
  for (const [pid, p] of game.players) {
    if (p.kind === "bot" || !p.connected) { game.players.delete(pid); continue; }
    p.ready = false;
    p.watching = false;
    p.scores = [];
    p.ball = null;
  }
  game.order = [];
  game.rev++;
}

export function stepGame(game, dt) {
  game.timer += dt;
  if (game.phase === "intro" || game.phase === "play") game.holeTime += dt;
  if (game.phase === "intro") {
    if (game.timer >= INTRO_TIME) {
      game.phase = "play";
      game.timer = 0;
      game.events.push({ kind: "play" });
    }
    return;
  }
  if (game.phase === "play") {
    stepBots(game, dt);
    stepBalls(game, dt);
    const limit = game.settings.time;
    if (limit > 0 && !game.hurried && game.timer >= limit - HURRY_AT) {
      game.hurried = true;
      game.events.push({ kind: "hurry" });
    }
    if (everyoneDone(game) || (limit > 0 && game.timer >= limit)) endHole(game);
    return;
  }
  if (game.phase === "scorecard" && game.timer >= SCORECARD_TIME) {
    if (game.index + 1 < game.holes.length) {
      game.index++;
      beginHole(game);
    } else {
      game.phase = "results";
      game.timer = 0;
      const champ = standings(game)[0];
      game.events.push({ kind: "gameOver", pid: champ?.pid ?? null });
      game.rev++;
    }
  }
}

function stepBalls(game, dt) {
  const hole = currentHole(game);
  for (const pid of game.order) {
    const p = game.players.get(pid);
    if (!p?.ball || p.done) continue;
    const events = [];
    stepBall(p.ball, hole, game.holeTime - dt, dt, events);
    for (const ev of events) {
      ev.pid = pid;
      game.events.push(ev);
      if (ev.kind === "cup") finish(game, p, p.strokes, true);
      else if (ev.kind === "water") {
        p.strokes += WATER_PENALTY;
        game.events.push({ kind: "penalty", pid, strokes: p.strokes });
      } else if (ev.kind === "stop" && p.strokes >= MAX_STROKES) pickUp(game, p);
    }
    // Back from the water to where it was putted from.
    if (p.ball.state === "water" && p.ball.timer >= WATER_BACK) {
      Object.assign(p.ball, { x: p.ball.fromX, z: p.ball.fromZ, vx: 0, vz: 0, state: "rest", timer: 0 });
      game.events.push({ kind: "back", pid });
      if (p.strokes >= MAX_STROKES) pickUp(game, p);
    }
  }
}

function finish(game, p, score, holed) {
  p.done = true;
  p.scores[game.index] = score;
  game.events.push({ kind: holed ? "holed" : "pickup", pid: p.pid, strokes: score, par: currentHole(game).par });
  game.rev++;
}
function pickUp(game, p) {
  if (!p.done) finish(game, p, PICKUP_SCORE, false);
}

// Done when every ball still being played by someone here is in or picked up. A player who left
// mid-hole isn't waited for.
function everyoneDone(game) {
  return game.order.every((pid) => {
    const p = game.players.get(pid);
    return !p || p.done || !p.connected;
  });
}

function endHole(game) {
  for (const pid of game.order) {
    const p = game.players.get(pid);
    if (p && !p.done) finish(game, p, PICKUP_SCORE, false);
  }
  game.phase = "scorecard";
  game.timer = 0;
  game.events.push({ kind: "holeOver", hole: game.index });
  game.rev++;
}

function stepBots(game, dt) {
  const hole = currentHole(game);
  for (const pid of game.order) {
    const p = game.players.get(pid);
    if (!p || p.kind !== "bot" || !canPutt(p)) continue;
    const shot = think(p.brain, p, p.ball, hole, game.holeTime, dt, game.rand);
    if (shot) hit(game, p, shot.angle, shot.power);
  }
}

export function takeEvents(game) {
  const out = game.events;
  game.events = [];
  return out;
}

// For the host page coming back after a reload: the hole being played starts again from its tee.
export function restartHole(game) {
  for (const p of game.players.values()) {
    if (p.scores.length > game.index) p.scores.length = game.index;
  }
  beginHole(game);
}

// What a score on a hole is called.
export function scoreName(strokes, par) {
  if (strokes === 1) return "Hole in one!";
  const d = strokes - par;
  return { "-3": "Albatross!", "-2": "Eagle!", "-1": "Birdie!", 0: "Par", 1: "Bogey", 2: "Double bogey", 3: "Triple bogey" }[d] ?? (d < 0 ? "Amazing!" : `+${d}`);
}
