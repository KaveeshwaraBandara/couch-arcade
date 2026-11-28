// Scribble Rush's rules: who's drawing, the word, guesses, hints and points. Pure simulation (no
// DOM); it runs only on the host, and remote screens get snapshots of it.
//
// Phases:  lobby → pick (the drawer chooses one of three words) → draw → reveal (the word and the
//          points) → pick (the next drawer) … → results (after everyone has drawn `rounds` times)
//
// Guesses are typed on phones and judged here ("type"), or, on one couch, shouted out loud while
// the drawer taps whoever got it ("shout"). The quicker you get it, the more you score; the
// drawer scores for everyone who gets it. A harder word scores more for everyone.
import { COLORS } from "../../../sim/constants.js";
import { seededRandom } from "../../../sim/random.js";
import {
  MAX_PLAYERS, MIN_PLAYERS, PICK_TIME, REVEAL_TIME, ALL_IN_PAUSE, HINT_AT, MIN_HINT_LETTERS,
  GUESS_GAP, FEED_LENGTH, MAX_GUESS, MAX_TRIES, INK_ASK_AGAIN, GUESS_MIN, GUESS_MAX, ORDER_BONUS, DRAWER_EACH, DRAWER_ALL,
  LEVEL_FACTOR, DRAW_TIME_CHOICES, ROUNDS_CHOICES, GUESS_MODES, LANGS, DROP_GRACE,
} from "../constants.js";
import { WORDS, LEVELS } from "../words.js";
import { judge, letters, shownWord, tidyGuess } from "./match.js";
import { createDrawing, applyInk, keepDrawing, isBlank } from "./ink.js";

export function createGame(seed = Math.floor(Math.random() * 2 ** 31)) {
  return {
    phase: "lobby",
    timer: 0, // seconds in this phase
    clock: 0, // seconds since the page started (for how long someone has been gone)
    players: new Map(), // pid → { pid, name, kind, color, ready, connected, watching, score, got, gotAt, points, close, lastGuess, tries }
    order: [], // everyone in this game, in drawing order
    settings: { rounds: ROUNDS_CHOICES[0], time: DRAW_TIME_CHOICES[0], lang: LANGS[0], mode: GUESS_MODES[0] },
    turns: [], // pid of the drawer for each turn
    turn: -1,
    drawer: null,
    choices: [], // the three words offered
    word: null, // the word being drawn ("a|b": answers)
    level: null,
    used: new Set(), // words already drawn this game
    drawing: createDrawing(),
    drawingId: 0, // goes up each turn
    inkQ: 0,
    inkGap: false, // some of the drawer's ink was lost: waiting for the phone to send it all again
    inkGapQ: 0, // the message that showed the gap
    hints: [], // which letters of the word are showing
    allInAt: null, // when the last guesser got it
    feed: [], // recent guesses for the big screen: { id, pid, kind: "guess" | "close" | "right" | "gone", text, points }
    feedId: 0,
    gallery: [], // each finished drawing: { word, pid, ops, got, of }
    seed,
    rand: seededRandom(seed),
    rev: 0, // goes up when the line-up, scores or turn change (remote screens get them only then)
    events: [],
  };
}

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
  const playing = [...game.players.values()].filter((p) => !p.watching).length;
  game.players.set(pid, {
    pid, name, kind, color, ready: false, connected: true,
    // Someone who joins mid-game can guess straight away (there's room on any couch for one more
    // guesser), but draws from the next game on.
    watching: playing >= MAX_PLAYERS,
    score: 0, got: false, gotAt: 0, points: 0, close: 0, lastGuess: -99, tries: [],
  });
  game.rev++;
  return true;
}

export function removePlayer(game, pid) {
  const p = game.players.get(pid);
  if (!p) return;
  if (game.phase === "lobby") game.players.delete(pid);
  else {
    p.connected = false;
    p.goneAt = game.clock;
  }
  game.rev++;
}

// Gone for good, or only for a moment (a phone that dropped off the wifi comes back in seconds)?
const gone = (game, p) => !p || (!p.connected && game.clock - (p.goneAt ?? 0) > DROP_GRACE);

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

const here = (game) => [...game.players.values()].filter((p) => p.connected && !p.watching);
export const canStart = (game) => here(game).length >= MIN_PLAYERS;
export const isPlaying = (game) => game.phase === "pick" || game.phase === "draw" || game.phase === "reveal";

// Everyone who can guess this turn: here, playing, and not the drawer.
export const guessers = (game) => here(game).filter((p) => p.pid !== game.drawer);

// Everyone in the game, best first.
export function standings(game) {
  return [...game.players.values()].filter((p) => !p.watching && (p.score > 0 || game.order.includes(p.pid)))
    .sort((a, b) => b.score - a.score || game.order.indexOf(a.pid) - game.order.indexOf(b.pid));
}

// ---------- The game ----------

export function startGame(game) {
  if (game.phase !== "lobby" && game.phase !== "results") return false;
  if (!canStart(game)) return false;
  for (const [pid, p] of game.players) {
    if (!p.connected) game.players.delete(pid);
  }
  for (const p of game.players.values()) {
    p.watching = false;
    p.score = 0;
  }
  // Drawing order: everyone in the order they joined, the same each round.
  game.order = [...game.players.keys()].slice(0, MAX_PLAYERS);
  for (const pid of [...game.players.keys()].slice(MAX_PLAYERS)) game.players.get(pid).watching = true;
  game.turns = [];
  for (let r = 0; r < game.settings.rounds; r++) game.turns.push(...game.order);
  game.turn = -1;
  game.used = new Set();
  game.gallery = [];
  game.feed = [];
  game.rand = seededRandom(game.seed);
  nextTurn(game);
  game.rev++;
  return true;
}

export function backToLobby(game) {
  game.phase = "lobby";
  game.timer = 0;
  game.drawer = null;
  game.word = null;
  for (const [pid, p] of game.players) {
    if (!p.connected) game.players.delete(pid);
    else {
      p.ready = false;
      p.watching = false;
    }
  }
  game.rev++;
}

// The round a turn is in (1, 2, …) and how many there are.
export const roundOf = (game) => ({ n: Math.floor(Math.max(0, game.turn) / Math.max(1, game.order.length)) + 1, of: game.settings.rounds });

function nextTurn(game) {
  // Skip anyone who has left.
  do game.turn++;
  while (game.turn < game.turns.length && !game.players.get(game.turns[game.turn])?.connected);
  if (game.turn >= game.turns.length || !canStart(game)) return finishGame(game);
  beginTurn(game, game.turns[game.turn]);
}

function beginTurn(game, drawer) {
  game.phase = "pick";
  game.timer = 0;
  game.drawer = drawer;
  game.word = null;
  game.level = null;
  game.choices = LEVELS.map((level) => ({ level, word: pickWord(game, level) }));
  game.drawing = createDrawing();
  game.drawingId++;
  game.inkQ = 0; // the number of the drawer's last ink message
  game.inkGap = false;
  game.hints = [];
  game.allInAt = null;
  for (const p of game.players.values()) {
    p.got = false;
    p.points = 0;
    p.close = 0;
    p.tries = [];
  }
  game.events.push({ kind: "pick", pid: game.drawer });
  game.rev++;
}

// A word of that level this game hasn't had, from the room's language.
function pickWord(game, level) {
  const list = WORDS[game.settings.lang]?.[level] ?? WORDS.en[level];
  const fresh = list.filter((w) => !game.used.has(w));
  const from = fresh.length ? fresh : list;
  return from[Math.floor(game.rand() * from.length)];
}

// The drawer picks a word (0, 1 or 2: easy, medium, hard).
export function chooseWord(game, pid, i) {
  if (game.phase !== "pick" || pid !== game.drawer) return false;
  const choice = game.choices[i];
  if (!choice) return false;
  game.word = choice.word;
  game.level = choice.level;
  game.used.add(choice.word);
  game.phase = "draw";
  game.timer = 0;
  game.events.push({ kind: "draw", pid, level: choice.level, letters: letters(choice.word).length });
  game.rev++;
  return true;
}

// Ink from the drawer's phone. Its messages are numbered (q): a gap means some were lost on the
// way (its connection dropped for a moment), so the drawing here is missing lines. Then nothing
// more is drawn until the phone starts again with { r: 1 } and sends its whole drawing.
export function ink(game, pid, m) {
  if (game.phase !== "draw" || pid !== game.drawer) return false;
  if (Number.isInteger(m.q)) {
    if (m.r) game.inkGap = false;
    // Ask once, and again every INK_ASK_AGAIN messages in case the answer itself got lost.
    else if (game.inkGap ? m.q - game.inkGapQ >= INK_ASK_AGAIN : m.q !== game.inkQ + 1) {
      game.inkGap = true;
      game.inkGapQ = m.q;
      game.events.push({ kind: "inkGap", pid });
    }
    game.inkQ = m.q;
  }
  if (game.inkGap) return false;
  return applyInk(game.drawing, m);
}

// Points for a right guess `left` seconds before time runs out, as the `nth` (0 = first) to get it.
export function guessPoints(left, total, nth, level) {
  const quick = Math.max(0, Math.min(1, left / total));
  const base = GUESS_MIN + (GUESS_MAX - GUESS_MIN) * quick + (ORDER_BONUS[nth] ?? 0);
  return Math.round((base * (LEVEL_FACTOR[level] ?? 1)) / 5) * 5;
}

function addFeed(game, item) {
  game.feed.push({ id: ++game.feedId, ...item });
  if (game.feed.length > FEED_LENGTH) game.feed.shift();
  game.rev++;
}

// A typed guess. Returns "right", "close", "wrong", or null if it doesn't count (too soon after
// the last one, not this player's place to guess, or nothing in it).
export function guess(game, pid, text) {
  const p = game.players.get(pid);
  if (game.phase !== "draw" || !p || p.watching || pid === game.drawer || p.got) return null;
  if (game.settings.mode !== "type") return null;
  const t = tidyGuess(text, MAX_GUESS);
  if (!t || game.timer - p.lastGuess < GUESS_GAP) return null;
  p.lastGuess = game.timer;
  const verdict = judge(t, game.word, game.settings.lang);
  // The player's own last few guesses, for their phone (only they see what they typed when close).
  p.tries.push({ w: t, v: verdict });
  if (p.tries.length > MAX_TRIES) p.tries.shift();
  if (verdict === "right") gotIt(game, p);
  else if (verdict === "close") {
    p.close++;
    addFeed(game, { pid, kind: "close" }); // everyone sees someone's close, not what they typed
    game.events.push({ kind: "close", pid });
  } else {
    addFeed(game, { pid, kind: "guess", text: t });
    game.events.push({ kind: "guess", pid });
  }
  return verdict;
}

// Shout mode: the drawer taps who said it.
export function award(game, drawerPid, pid) {
  if (game.phase !== "draw" || drawerPid !== game.drawer || game.settings.mode !== "shout") return false;
  const p = game.players.get(pid);
  if (!p || p.watching || p.got || pid === game.drawer) return false;
  gotIt(game, p);
  return true;
}

function gotIt(game, p) {
  const nth = guessers(game).filter((q) => q.got).length;
  p.got = true;
  p.gotAt = game.timer;
  p.points = guessPoints(game.settings.time - game.timer, game.settings.time, nth, game.level);
  p.score += p.points;
  addFeed(game, { pid: p.pid, kind: "right", points: p.points });
  game.events.push({ kind: "right", pid: p.pid, points: p.points, nth });
  if (guessers(game).every((q) => q.got)) game.allInAt = game.timer;
}

// Is anyone left to guess (or only away for a moment)?
const anyGuessers = (game) => [...game.players.values()].some((p) => !p.watching && p.pid !== game.drawer && !gone(game, p));

export function stepGame(game, dt) {
  game.timer += dt;
  game.clock += dt;
  if (game.phase === "pick") {
    if (gone(game, game.players.get(game.drawer))) return endTurn(game, "left");
    if (!anyGuessers(game)) return endTurn(game, "alone");
    // Too slow to choose: the middle one.
    if (game.timer >= PICK_TIME) chooseWord(game, game.drawer, 1);
    return;
  }
  if (game.phase === "draw") {
    if (gone(game, game.players.get(game.drawer))) return endTurn(game, "left");
    if (!anyGuessers(game)) return endTurn(game, "alone");
    const total = game.settings.time;
    // Hints: a letter, then another, as the clock runs down.
    const count = letters(game.word).filter((l) => !l.gap).length;
    HINT_AT.forEach((at, i) => {
      if (game.hints.length === i && game.timer >= total * at && count >= MIN_HINT_LETTERS[i]) revealLetter(game);
    });
    if (game.allInAt != null && game.timer - game.allInAt >= ALL_IN_PAUSE) return endTurn(game, "all");
    if (game.timer >= total) endTurn(game, "time");
    return;
  }
  if (game.phase === "reveal" && game.timer >= REVEAL_TIME) nextTurn(game);
}

function revealLetter(game) {
  const ls = letters(game.word);
  const hidden = ls.map((l, i) => i).filter((i) => !ls[i].gap && !game.hints.includes(i));
  if (hidden.length <= 1) return; // never give the whole word away
  game.hints.push(hidden[Math.floor(game.rand() * hidden.length)]);
  game.events.push({ kind: "hint" });
  game.rev++;
}

// The hint as everyone else sees it: each letter, or "" while it's hidden; gaps are " " or "-".
export function hintOf(game) {
  if (!game.word) return [];
  return letters(game.word).map((l, i) => (l.gap ? l.ch : game.hints.includes(i) ? l.ch : ""));
}

function endTurn(game, why) {
  const drawer = game.players.get(game.drawer);
  const got = guessers(game).filter((p) => p.got).length;
  const of = guessers(game).length;
  if (drawer && game.word && why !== "left") {
    const each = DRAWER_EACH * got + (got && got === of ? DRAWER_ALL : 0);
    drawer.points = Math.round((each * (LEVEL_FACTOR[game.level] ?? 1)) / 5) * 5;
    drawer.score += drawer.points;
  }
  if (game.word && !isBlank(game.drawing)) {
    game.gallery.push({ word: shownWord(game.word), pid: game.drawer, ops: keepDrawing(game.drawing), got, of });
  }
  if (why === "left") addFeed(game, { pid: game.drawer, kind: "gone" });
  if (!game.word) return nextTurn(game); // left before choosing: nothing to show
  game.phase = "reveal";
  game.timer = 0;
  game.events.push({ kind: "reveal", why, word: shownWord(game.word), got, of });
  game.rev++;
}

function finishGame(game) {
  game.phase = "results";
  game.timer = 0;
  game.drawer = null;
  game.word = null;
  const champ = standings(game)[0];
  game.events.push({ kind: "gameOver", pid: champ?.pid ?? null });
  game.rev++;
}

// For the host page coming back after a reload: the turn being played starts again with a fresh
// choice of words, and everyone gets a moment to reconnect.
export function restartTurn(game) {
  game.turn = Math.max(-1, game.turn - 1);
  game.feed = [];
  game.clock = 0;
  for (const p of game.players.values()) p.goneAt = 0;
  const drawer = game.turns[game.turn + 1];
  if (!drawer) return finishGame(game);
  game.turn++;
  beginTurn(game, drawer);
}

export function takeEvents(game) {
  const out = game.events;
  game.events = [];
  return out;
}
