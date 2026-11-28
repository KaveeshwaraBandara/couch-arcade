// Saucer Sumo's rules: who's in, the rounds, and who wins. Pure simulation (no DOM); it runs only
// on the host, and remote screens get snapshots of it.
//
// Phases:  lobby → countdown (3, 2, 1) → fight → roundOver ("Mia wins round 2!") → countdown …
//          … → results (someone has won enough rounds)
// In a fight everyone drives their saucer round a floating arena of hexagonal tiles, bumping and
// dashing into the others. Off the edge you go, and you're out until the next round. Partway into
// a round the outer ring of tiles crumbles, then the next, so it always comes to an end. The last
// saucer left wins the round.
import { COLORS } from "../../../sim/constants.js";
import { seededRandom } from "../../../sim/random.js";
import {
  MAX_SAUCERS, START_RING, COUNTDOWN, ROUND_OVER_TIME, MAX_ROUND, OUT_AFTER, CREDIT_TIME,
  WINS_CHOICES, BOT_CHOICES,
} from "../constants.js";
import { TILES, collapsePlan, tileStates } from "./arena.js";
import { createSaucer, drive, collide, fall } from "./saucers.js";
import { createBrain, think } from "./bots.js";

const BOT_NAMES = ["Zip", "Nova", "Bolt", "Pixel", "Comet", "Orbit", "Blip"];

export function createGame(seed = Math.floor(Math.random() * 2 ** 31)) {
  return {
    phase: "lobby",
    timer: 0, // seconds in this phase
    round: 0,
    roundTime: 0, // seconds since this round's fight began (the tiles crumble on this clock)
    players: new Map(), // pid → { pid, name, kind, color, ready, connected, wins, kos, input, brain? }
    order: [], // the pids in this game (phones, keyboards and bots), in the order they joined
    saucers: [], // one per player in the game
    plan: new Array(TILES.length).fill(Infinity), // when each tile drops (round seconds)
    tiles: new Uint8Array(TILES.length), // 0 solid, 1 crumbling, 2 gone
    roundWinner: null, // pid, or null for a draw
    champion: null, // the game's winner
    settings: { wins: WINS_CHOICES[0], bots: BOT_CHOICES[0], skill: "normal" },
    seed,
    rand: null, // this round's random numbers (from the seed and the round)
    rev: 0, // goes up when the line-up or scores change (remote screens get them only then)
    events: [],
  };
}

// ---------- Players ----------

// Adds a player, or welcomes one back. Returns true if they're new. Someone who joins mid-game
// watches until the next game (bots are added at the start).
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
    pid, name, kind, color, ready: false, connected: true, wins: 0, kos: 0, falls: 0,
    watching: game.phase !== "lobby",
    input: { x: 0, y: 0, dash: false, brace: false },
  });
  game.rev++;
  return true;
}

// In the lobby a player who leaves is gone; mid-game their saucer stops (and likely gets pushed
// off), but they keep their place in case they come back.
export function removePlayer(game, pid) {
  const p = game.players.get(pid);
  if (!p) return;
  if (game.phase === "lobby") game.players.delete(pid);
  else { p.connected = false; p.input = { x: 0, y: 0, dash: false, brace: false }; }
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

// A phone's or keyboard's controls: stick x, y (-1..1), dash (a press), brace (held).
export function setInput(game, pid, { x = 0, y = 0, dash = false, brace = false }) {
  const p = game.players.get(pid);
  if (!p || p.kind === "bot") return;
  const clamp = (v) => Math.max(-1, Math.min(1, Number(v) || 0));
  p.input.x = clamp(x);
  p.input.y = clamp(y);
  p.input.brace = !!brace;
  if (dash) p.input.dash = true; // kept until the next step uses it
}

export const saucerOf = (game, pid) => game.saucers.find((s) => s.pid === pid) ?? null;
export const isPlaying = (game) => game.phase === "countdown" || game.phase === "fight" || game.phase === "roundOver";

// Everyone in the game, best first: round wins, then knock-outs, then fewest falls.
export function standings(game) {
  return game.order
    .map((pid) => game.players.get(pid))
    .filter(Boolean)
    .sort((a, b) => b.wins - a.wins || b.kos - a.kos || a.falls - b.falls);
}

// ---------- The game ----------

// Starts a game with everyone connected, plus the computer players the lobby asked for.
export function startGame(game) {
  if (game.phase !== "lobby" && game.phase !== "results") return false;
  for (const [pid, p] of game.players) {
    if (p.kind === "bot" || !p.connected) game.players.delete(pid);
  }
  const people = [...game.players.values()].slice(0, MAX_SAUCERS);
  const bots = Math.max(0, Math.min(game.settings.bots, MAX_SAUCERS - people.length, BOT_NAMES.length));
  const used = new Set(people.map((p) => p.color));
  for (let i = 0; i < bots; i++) {
    let color = 0;
    while (used.has(color)) color++;
    used.add(color);
    const pid = `bot${i + 1}`;
    game.players.set(pid, {
      pid, name: BOT_NAMES[i], kind: "bot", color, ready: true, connected: true, wins: 0, kos: 0, falls: 0,
      watching: false, input: { x: 0, y: 0, dash: false, brace: false }, brain: null,
    });
  }
  if (game.players.size < 2) {
    // Nobody to push around: put the bots back the way they were and stay in the lobby.
    for (const [pid, p] of game.players) if (p.kind === "bot") game.players.delete(pid);
    return false;
  }
  game.order = [...game.players.keys()].slice(0, MAX_SAUCERS);
  for (const p of game.players.values()) {
    Object.assign(p, { wins: 0, kos: 0, falls: 0, ready: false, watching: !game.order.includes(p.pid) });
  }
  game.round = 0;
  game.champion = null;
  game.rev++;
  startRound(game);
  return true;
}

export function backToLobby(game) {
  for (const [pid, p] of game.players) {
    if (p.kind === "bot" || !p.connected) { game.players.delete(pid); continue; }
    Object.assign(p, { ready: false, watching: false, wins: 0, kos: 0, falls: 0 });
  }
  game.order = [];
  game.saucers = [];
  game.round = 0;
  game.tiles.fill(0);
  game.plan.fill(Infinity);
  game.roundWinner = game.champion = null;
  setPhase(game, "lobby");
  game.rev++;
}

// Fights the current round again from its countdown (after the host page reloads).
export function restartRound(game) {
  game.round = Math.max(0, game.round - 1);
  startRound(game);
}

// Everyone back on a whole arena, spread round a circle facing the middle.
function startRound(game) {
  game.round++;
  game.rand = seededRandom(game.seed + game.round * 7907);
  game.plan = collapsePlan(game.rand);
  game.roundTime = 0;
  tileStates(game.plan, 0, game.tiles);
  const n = game.order.length;
  const turn = game.rand() * Math.PI * 2;
  game.saucers = game.order.map((pid, i) => {
    const a = turn + (i / n) * Math.PI * 2;
    return createSaucer(pid, Math.cos(a) * START_RING, Math.sin(a) * START_RING, a + Math.PI);
  });
  for (const pid of game.order) {
    const p = game.players.get(pid);
    p.input = { x: 0, y: 0, dash: false, brace: false };
    if (p.kind === "bot") p.brain = createBrain(game.settings.skill);
  }
  game.roundWinner = null;
  setPhase(game, "countdown");
  game.events.push({ kind: "round", round: game.round });
}

function setPhase(game, phase) {
  game.phase = phase;
  game.timer = 0;
}

// One fixed step (1/60 s). Things that happen pile up in game.events until takeEvents().
export function stepGame(game, dt) {
  game.timer += dt;
  switch (game.phase) {
    case "countdown": {
      const before = Math.ceil(COUNTDOWN - (game.timer - dt));
      const now = Math.ceil(COUNTDOWN - game.timer);
      if (now !== before && now > 0) game.events.push({ kind: "count", n: now });
      if (game.timer >= COUNTDOWN) {
        setPhase(game, "fight");
        game.events.push({ kind: "go" });
      }
      break;
    }
    case "fight":
      fight(game, dt);
      break;
    case "roundOver":
      // Saucers still on the floor can keep driving about while the banner shows.
      moveSaucers(game, dt, false);
      if (game.timer >= ROUND_OVER_TIME) {
        const champ = standings(game).find((p) => p.wins >= game.settings.wins);
        if (champ) {
          game.champion = champ.pid;
          setPhase(game, "results");
          game.events.push({ kind: "gameOver", pid: champ.pid });
          game.rev++;
        } else {
          startRound(game);
        }
      }
      break;
  }
}

function fight(game, dt) {
  game.roundTime += dt;
  const before = game.tiles.slice();
  tileStates(game.plan, game.roundTime, game.tiles);
  for (let i = 0; i < game.tiles.length; i++) {
    if (game.tiles[i] !== before[i]) game.events.push({ kind: game.tiles[i] === 1 ? "crack" : "drop", tile: i });
  }
  moveSaucers(game, dt, true);

  // The round ends when one saucer (or none) is left on the floor and everyone else is out.
  const standing = game.saucers.filter((s) => s.alive && !s.falling);
  const falling = game.saucers.some((s) => s.alive && s.falling);
  if ((standing.length <= 1 && !falling) || game.roundTime >= MAX_ROUND) {
    const winner = standing.length === 1 && game.roundTime < MAX_ROUND ? standing[0].pid : null;
    game.roundWinner = winner;
    if (winner) game.players.get(winner).wins++;
    setPhase(game, "roundOver");
    game.events.push({ kind: "roundOver", pid: winner });
    game.rev++;
  }
}

// Bots think, everyone drives, bumps are sorted out, and anyone without floor falls.
function moveSaucers(game, dt, scoring) {
  for (const s of game.saucers) {
    if (!s.alive) continue;
    const p = game.players.get(s.pid);
    if (s.falling) {
      if (fall(s, game.tiles, dt, game.events) && s.fallT >= OUT_AFTER) out(game, s, scoring);
      continue;
    }
    const input = p.kind === "bot" ? think(p.brain, s, game.saucers, game.tiles, dt, game.rand) : p.input;
    drive(s, input, dt, game.events);
    p.input.dash = false;
    fall(s, game.tiles, dt, game.events);
  }
  collide(game.saucers, game.roundTime, game.events);
}

// A saucer has fallen out of the arena: whoever bumped it last (lately) gets the knock-out.
function out(game, s, scoring) {
  s.alive = false;
  const by = s.lastHit && game.roundTime - s.lastHit.at <= CREDIT_TIME && s.lastHit.by !== s.pid ? s.lastHit.by : null;
  if (scoring) {
    game.players.get(s.pid).falls++;
    if (by && game.players.has(by)) game.players.get(by).kos++;
  }
  game.events.push({ kind: "out", pid: s.pid, by });
  game.rev++;
}

export const takeEvents = (game) => game.events.splice(0);
