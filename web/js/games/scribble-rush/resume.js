// Saving and restoring a game, so the host page can be reloaded mid-game (see web/js/host-resume.js).
// Scores and the gallery stay; the turn being played starts again with a fresh choice of words
// (the drawing so far is lost, and the word may have been seen on someone's phone).
import { restartTurn } from "./sim/game.js";

export function serializeGame(game) {
  return {
    phase: game.phase, settings: game.settings, seed: game.seed, order: game.order, turns: game.turns, turn: game.turn,
    used: [...game.used], gallery: game.gallery, feedId: game.feedId, drawingId: game.drawingId,
    players: [...game.players.values()].map((p) => ({ pid: p.pid, name: p.name, kind: p.kind, color: p.color, ready: p.ready, watching: p.watching, score: p.score })),
  };
}

// Puts a saved game back into `game`. Phone players start as disconnected until the relay tells
// us they're still here (a moment after we reconnect).
export function restoreGame(game, data) {
  Object.assign(game.settings, data.settings);
  game.seed = data.seed ?? game.seed;
  game.order = data.order ?? [];
  game.turns = data.turns ?? [];
  game.turn = data.turn ?? -1;
  game.used = new Set(data.used ?? []);
  game.gallery = data.gallery ?? [];
  game.feedId = data.feedId ?? 0;
  game.drawingId = data.drawingId ?? 0;
  game.players = new Map();
  for (const p of data.players ?? []) {
    game.players.set(p.pid, { ...p, connected: false, got: false, gotAt: 0, points: 0, close: 0, lastGuess: -99, tries: [] });
  }
  if (data.phase === "lobby" || data.phase === "results") game.phase = data.phase;
  else if (game.turns.length) restartTurn(game);
  else game.phase = "lobby";
  game.rev++;
}
