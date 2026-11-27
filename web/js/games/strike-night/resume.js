// Saving and restoring a game, so the host page can be reloaded mid-game (see web/js/host-resume.js).
// A ball that was rolling when the page went away is bowled again: the pins go back to how they
// were when it was let go.

export function serializeGame(game) {
  const rolling = game.phase === "rolling";
  return {
    phase: rolling ? "aim" : game.phase,
    order: game.order,
    turn: game.turn,
    turnFrame: game.turnFrame,
    aim: game.aim,
    pins: rolling ? game.pinsAtThrow : game.pins,
    rack: game.rack,
    last: game.last,
    settings: game.settings,
    seed: game.seed,
    throws: game.throws,
    players: [...game.players.values()],
  };
}

// Puts a saved game back into `game`. Phone players start as disconnected until the relay tells
// us they're still here (a moment after we reconnect).
export function restoreGame(game, data) {
  Object.assign(game, {
    phase: data.phase, timer: 0, order: data.order ?? [], turn: data.turn ?? 0, turnFrame: data.turnFrame ?? 1,
    aim: data.aim ?? 0, rack: (data.rack ?? 0) + 1, last: data.last ?? null, seed: data.seed ?? game.seed,
    throws: data.throws ?? 0, ball: null, charge: null,
  });
  if (Array.isArray(data.pins) && data.pins.length === 10) game.pins = data.pins.map((p) => ({ ...p, vx: 0, vz: 0 }));
  Object.assign(game.settings, data.settings);
  game.players = new Map();
  for (const p of data.players ?? []) game.players.set(p.pid, { ...p, connected: p.kind !== "phone", away: 0 });
  game.rev++;
  return game;
}
