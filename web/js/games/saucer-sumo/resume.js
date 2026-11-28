// Saving and restoring a game, so the host page can be reloaded mid-game (see web/js/host-resume.js).
// The round that was being fought starts again from its countdown; round wins and knock-outs stay.
import { restartRound } from "./sim/game.js";

export function serializeGame(game) {
  return {
    phase: game.phase, round: game.round, order: game.order, settings: game.settings, seed: game.seed,
    champion: game.champion, roundWinner: game.roundWinner,
    players: [...game.players.values()].map(({ brain, input, ...p }) => p),
  };
}

// Puts a saved game back into `game`. Phone players start as disconnected until the relay tells
// us they're still here (a moment after we reconnect); computer players are always here.
export function restoreGame(game, data) {
  Object.assign(game.settings, data.settings);
  game.seed = data.seed ?? game.seed;
  game.order = data.order ?? [];
  game.round = data.round ?? 0;
  game.champion = data.champion ?? null;
  game.roundWinner = data.roundWinner ?? null;
  game.players = new Map();
  for (const p of data.players ?? []) {
    game.players.set(p.pid, { ...p, connected: p.kind === "bot", input: { x: 0, y: 0, dash: false, brace: false } });
  }
  if (data.phase === "lobby" || data.phase === "results") {
    game.phase = data.phase;
    if (data.phase === "lobby") for (const [pid, p] of game.players) if (p.kind === "bot") game.players.delete(pid);
  } else if (game.order.length >= 2) {
    restartRound(game);
  } else {
    game.phase = "lobby";
  }
  game.rev++;
}
