// The best lap ever driven on each track, kept in this browser (the host's).
// Bots don't set records: they're for people.

const key = (trackId) => `ca-best-${trackId}`;

export function loadRecord(trackId, storage = globalThis.localStorage) {
  try {
    const r = JSON.parse(storage?.getItem(key(trackId)) || "null");
    return r && Number.isFinite(r.time) && r.time > 0 ? r : null;
  } catch {
    return null;
  }
}

// Offers a lap time. Saves it and returns true if it beats the record (or there wasn't one).
export function offerLap(trackId, time, name, storage = globalThis.localStorage) {
  if (!(time > 0)) return false;
  const best = loadRecord(trackId, storage);
  if (best && best.time <= time) return false;
  try { storage?.setItem(key(trackId), JSON.stringify({ time, name })); } catch {}
  return true;
}
