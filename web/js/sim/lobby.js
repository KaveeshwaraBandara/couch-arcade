// Lobby rules: picking a colour and car, and getting ready. The host decides, so two players
// can never end up with the same colour.
import { COLORS, CAR_MODELS } from "./constants.js";
import { TRACKS } from "./tracks/index.js";

export const HOST_VOTER = "host"; // the big screen's own vote (a click on a track card)

// Colours already used by cars other than `pid`.
export function takenColors(race, pid) {
  return [...race.cars.values()].filter((c) => c.pid !== pid).map((c) => c.color);
}

// A player asks for a colour and car shape. Returns true if anything changed.
// Only allowed in the lobby; a colour someone else has is refused (the car keeps its old one).
export function pickCar(race, pid, { color, model } = {}) {
  const car = race.cars.get(pid);
  if (!car || race.phase !== "lobby" || car.ready) return false;
  let changed = false;
  if (Number.isInteger(color) && color >= 0 && color < COLORS.length && color !== car.color) {
    if (!takenColors(race, pid).includes(color)) { car.color = color; changed = true; }
  }
  if (Number.isInteger(model) && model >= 0 && model < CAR_MODELS && model !== car.model) {
    car.model = model;
    changed = true;
  }
  return changed;
}

export function setReady(race, pid, on) {
  const car = race.cars.get(pid);
  if (!car || race.phase !== "lobby") return false;
  car.ready = !!on;
  return true;
}

// Players who need to tap Ready: connected phones (isPhone tells them apart from keyboard players).
export function readyCount(race, isPhone) {
  const players = [...race.cars.values()].filter((c) => c.connected && isPhone(c.pid));
  return { ready: players.filter((c) => c.ready).length, total: players.length };
}

// True when there's at least one phone player and every one of them is ready.
export function everyoneReady(race, isPhone) {
  const { ready, total } = readyCount(race, isPhone);
  return total > 0 && ready === total;
}

// ---------- Track voting ----------
// Every phone (and the host) gets one vote. The most-voted track is raced; ties are broken at
// random when the race starts. Votes are cleared when a race starts, so each race is a new vote.

export function voteTrack(race, pid, trackId) {
  if (race.phase !== "lobby" && race.phase !== "results") return false;
  if (!TRACKS[trackId] || (pid !== HOST_VOTER && !race.cars.has(pid))) return false;
  race.votes.set(pid, trackId);
  return true;
}

// { trackId: votes } counting only people who are still here.
export function voteCounts(race) {
  const counts = {};
  for (const [pid, id] of race.votes) {
    if (pid === HOST_VOTER || race.cars.get(pid)?.connected) counts[id] = (counts[id] ?? 0) + 1;
  }
  return counts;
}

// The track(s) with the most votes ([] if nobody voted).
export function leadingTracks(race) {
  const counts = voteCounts(race);
  const best = Math.max(0, ...Object.values(counts));
  return best ? Object.keys(counts).filter((id) => counts[id] === best) : [];
}

// Which track to show in the lobby while people vote: keep the current one if it's tied for the lead.
export function previewTrackId(race) {
  const leaders = leadingTracks(race);
  if (!leaders.length || leaders.includes(race.track.id)) return race.track.id;
  return leaders[0];
}

// The track to race now: the leader, or a random pick among tied leaders.
export function chooseTrackId(race, rand = Math.random) {
  const leaders = leadingTracks(race);
  if (!leaders.length) return race.track.id;
  return leaders[Math.floor(rand() * leaders.length) % leaders.length];
}
