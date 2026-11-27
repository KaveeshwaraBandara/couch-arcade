// Lets the host page be reloaded without losing the game. Every second the host saves the game to
// sessionStorage (it lives as long as the browser tab); after a reload with the same ?room= it
// puts everything back. Phones stay connected to the relay the whole time, and the relay
// re-announces them to the returning host, so nobody has to scan again.
// What gets saved is up to each game (session.save()); this just stores it with the room.

const KEY = "ca-host-resume";
const MAX_AGE = 10 * 60 * 1000; // older than this (the relay has closed the room by then): start fresh

// data: { game: id, state: the game's own saved data, ...anything else the platform keeps }
export function saveSession(room, data, storage = globalThis.sessionStorage) {
  try { storage?.setItem(KEY, JSON.stringify({ v: 2, room, savedAt: Date.now(), ...data })); } catch {}
}

// The saved game for this room, or null.
export function loadSession(room, storage = globalThis.sessionStorage, now = Date.now()) {
  try {
    const data = JSON.parse(storage?.getItem(KEY) || "null");
    if (!data || data.v !== 2 || data.room !== room || now - data.savedAt > MAX_AGE) return null;
    return data;
  } catch {
    return null;
  }
}
