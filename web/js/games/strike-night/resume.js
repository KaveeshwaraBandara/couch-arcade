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
  if (Array.isArray(data.pins) && data.pins.length === 10) {
    // (Saves from before the 3D physics have no rotation: their knocked-over pins are cleared away.)
    game.pins = data.pins.map((p, i) => ({
      n: i + 1, x: p.x, y: p.y ?? 0, z: p.z, q: Array.isArray(p.q) ? p.q : [0, 0, 0, 1], hit: false,
      state: p.state === "up" ? "up" : p.state === "down" && Array.isArray(p.q) ? "down" : "gone",
    }));
  }
  game.phys?.setPins(game.pins);
  Object.assign(game.settings, data.settings);
  game.players = new Map();
  for (const p of data.players ?? []) game.players.set(p.pid, { ...p, connected: p.kind !== "phone", away: 0 });
  game.rev++;
  return game;
}
