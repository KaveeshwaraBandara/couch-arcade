// Saving and restoring a game, so the host page can be reloaded mid-game (see web/js/host-resume.js).
// The hole being played starts again from its tee; the scorecard so far stays.
import { restartHole, holeList } from "./sim/game.js";

export function serializeGame(game) {
  return {
    phase: game.phase, index: game.index, holes: game.holes, order: game.order, settings: game.settings, seed: game.seed,
    players: [...game.players.values()].map(({ brain, ball, charge, ...p }) => p),
  };
}

// Puts a saved game back into `game`. Phone players start as disconnected until the relay tells
// us they're still here (a moment after we reconnect); computer players are always here.
export function restoreGame(game, data) {
  Object.assign(game.settings, data.settings);
  game.seed = data.seed ?? game.seed;
  game.order = data.order ?? [];
  game.holes = data.holes ?? holeList(game.settings.holes);
  game.index = data.index ?? 0;
  game.players = new Map();
  for (const p of data.players ?? []) {
    game.players.set(p.pid, { ...p, scores: p.scores ?? [], connected: p.kind === "bot", ball: null, done: false, strokes: 0 });
  }
  if (data.phase === "lobby" || data.phase === "results") {
    game.phase = data.phase;
    if (data.phase === "lobby") for (const [pid, p] of game.players) if (p.kind === "bot") game.players.delete(pid);
  } else if (data.phase === "scorecard" && game.index + 1 >= game.holes.length) {
    game.phase = "results"; // the last hole was finished: straight to the results
  } else if (game.order.length) {
    // A finished hole (on the scorecard) moves on to the next one.
    if (data.phase === "scorecard") game.index++;
    restartHole(game);
  } else {
    game.phase = "lobby";
  }
  game.rev++;
}
