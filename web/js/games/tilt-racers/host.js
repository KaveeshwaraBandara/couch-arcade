// Tilt Racers on the big screen: the race, its lobby extras (track vote, bots, catch-up), drawing,
// sounds, phone feedback, records, and what goes to remote screens and phones.
// The platform (web/js/host.js) handles rooms, players joining, ready-up and the main loop; it
// talks to the race only through the session returned here (see web/js/games/index.js).
import {
  createRace, addCar, removeCar, startCountdown, backToLobby, step, standings, pickCar, setReady, readyCount,
  takenColors, TRACK_LIST, trackById, setTrack, voteTrack, voteCounts, previewTrackId, chooseTrackId, HOST_VOTER,
  fillGrid,
} from "../../sim/index.js";
import { SnapshotEncoder } from "../../sim/snapshot.js";
import { trackPreviewSvg } from "../../render/track-preview.js";
import { createRenderer } from "../../render/renderer.js";
import { GameAudio } from "../../render/audio.js";
import { loadRaceSettings, bindRaceSettings } from "../../race-settings.js";
import { loadRecord, offerLap } from "../../records.js";
import { serializeRace, restoreRace } from "./resume.js";
import { playerCards, renderHud, renderResults } from "./ui.js";

// Slow motion when the winner crosses the line: the physics runs at SLOWMO_RATE of real time.
const SLOWMO_SECONDS = 1.4;
const SLOWMO_RATE = 0.3;

const LOBBY_HTML = `
  <div id="tracks" class="track-picker" role="group" aria-label="Track for the next race (click to vote)"></div>
  <div id="race-settings" class="race-settings">
    <label>Fill with bots up to
      <select data-setting="grid">
        <option value="0">No bots</option><option value="4">4 cars</option><option value="6">6 cars</option><option value="8">8 cars</option>
      </select>
    </label>
    <label>Bot skill
      <select data-setting="botSkill"><option value="easy">Easy</option><option value="medium">Medium</option><option value="hard">Hard</option></select>
    </label>
    <label>Catch-up
      <select data-setting="catchUp"><option value="off">Off</option><option value="low">Low</option><option value="high">High</option></select>
    </label>
  </div>`;

export function createRacersHost(ctx, saved) {
  const race = createRace();
  race.settings = loadRaceSettings();
  if (saved) restoreRace(race, saved);

  // ---------- Lobby extras: track vote and race settings ----------
  ctx.lobbyEl.innerHTML = LOBBY_HTML;
  bindRaceSettings(ctx.lobbyEl.querySelector("#race-settings"), race.settings);
  const trackButtons = new Map();
  for (const track of TRACK_LIST) {
    const b = document.createElement("button");
    b.type = "button";
    b.className = "track-card secondary";
    b.innerHTML = `${trackPreviewSvg(track)}<span class="track-name">${track.name}</span>
      <span class="track-blurb">${track.blurb}</span><span class="votes"></span>`;
    b.addEventListener("click", () => { if (voteTrack(race, HOST_VOTER, track.id)) votesChanged(); });
    ctx.lobbyEl.querySelector("#tracks").append(b);
    trackButtons.set(track.id, b);
  }
  function renderTracks() {
    const counts = voteCounts(race);
    for (const [id, b] of trackButtons) {
      b.setAttribute("aria-pressed", String(id === race.track.id));
      const n = counts[id] ?? 0;
      b.querySelector(".votes").textContent = n ? `${n} vote${n === 1 ? "" : "s"}` : "";
    }
  }
  // While people vote, the lobby shows the track that's winning.
  function votesChanged() {
    if (race.phase === "lobby") {
      const id = previewTrackId(race);
      if (id !== race.track.id) setTrack(race, trackById(id));
    }
    renderTracks();
    ctx.lobbyChanged();
  }
  renderTracks();

  // "Change track" on the results: back to the lobby with the track picker ready to choose from.
  ctx.resultsExtra.innerHTML = `<button id="change-track" class="secondary">Change track</button>`;
  ctx.resultsExtra.querySelector("#change-track").addEventListener("click", () => {
    ctx.backToLobby();
    ctx.lobbyEl.querySelector(".track-card[aria-pressed='true']")?.focus();
  });

  // ---------- Drawing and sound ----------
  const audio = new GameAudio();
  let renderer = null;
  let low = false;
  const ready = createRenderer(ctx.canvas).then((r) => { renderer = r; r.setLow(low); });
  const encoder = new SnapshotEncoder(); // full snapshot once a second, small deltas in between
  let slowmo = 0;

  // Phone feedback and records for each thing that happened in a physics step.
  function react(ev) {
    if (ev.kind === "wall") ctx.toPhone(ev.pid, { t: "buzz", k: "bump" });
    else if (ev.kind === "bump") {
      for (const pid of [ev.pid, ev.other]) ctx.toPhone(pid, { t: "buzz", k: "bump" });
    } else if (ev.kind === "boost" || ev.kind === "driftBoost") ctx.toPhone(ev.pid, { t: "buzz", k: "boost" });
    else if (ev.kind === "finish" || ev.kind === "lap") { ctx.toPhone(ev.pid, { t: "buzz", k: ev.kind }); ctx.tellPlayer(ev.pid); }
    else if (ev.kind === "itemPick" || ev.kind === "itemUse") { ctx.tellPlayer(ev.pid); if (ev.kind === "itemPick") ctx.toPhone(ev.pid, { t: "buzz", k: "item" }); }
    else if (ev.kind === "spinOut") ctx.toPhone(ev.pid, { t: "buzz", k: "hit" });
    else if (ev.kind === "shieldBlock") ctx.toPhone(ev.pid, { t: "buzz", k: "bump" });
    if (ev.kind === "finish" && ev.place === 1) slowmo = SLOWMO_SECONDS;
    // A player's lap faster than this track's record becomes the new record.
    const lapper = ev.lapTime ? race.cars.get(ev.pid) : null;
    if (lapper && lapper.kind !== "bot" && offerLap(race.track.id, ev.lapTime, lapper.name)) {
      race.record = { time: ev.lapTime, name: lapper.name, isNew: true };
    }
  }

  return {
    state: race,
    ready,
    audio,

    join(pid, name, kind) {
      const isNew = !race.cars.has(pid);
      addCar(race, pid, name, kind);
      renderTracks();
      return isNew;
    },
    leave(pid) {
      removeCar(race, pid);
      renderTracks();
    },
    has: (pid) => race.cars.has(pid),
    connected: (pid) => race.cars.get(pid)?.connected !== false,

    message(pid, m) {
      const car = race.cars.get(pid);
      if (!car) return;
      if (m.t === "in") {
        car.steer = Math.max(-1, Math.min(1, (m.s || 0) / 100));
        car.boostHeld = !!m.h;
        if (m.b) car.boostPress = true;
        // The gamepad layout also sends its pedals (0..100) and the DRIFT button. Phones that
        // don't send them keep automatic throttle.
        if (m.g != null) {
          car.throttle = Math.max(0, Math.min(1, m.g / 100));
          car.brake = Math.max(0, Math.min(1, (m.k || 0) / 100));
          car.driftHeld = !!m.d;
        }
      } else if (m.t === "use") {
        car.wantUse = true;
      } else if (m.t === "pick") {
        // The host decides: a refused pick still gets an answer, so the phone shows the real colour.
        if (pickCar(race, pid, { color: m.color, model: m.model })) ctx.lobbyChanged();
        else ctx.tellPlayer(pid);
      } else if (m.t === "ready") {
        if (setReady(race, pid, m.on)) ctx.lobbyChanged();
      } else if (m.t === "vote") {
        if (voteTrack(race, pid, m.id)) votesChanged();
      }
    },

    keyboard(keys, players) {
      for (const kp of players) {
        const car = race.cars.get(kp.pid);
        if (!car) continue;
        car.steer = (keys.has(kp.right) ? 1 : 0) - (keys.has(kp.left) ? 1 : 0);
        const held = keys.has(kp.up);
        if (held && !car.boostHeld) car.boostPress = true; // the moment the key goes down
        car.boostHeld = held;
        if (keys.has(kp.down)) car.wantUse = true;
      }
    },

    phase: () => race.phase,
    playing: () => race.phase === "countdown" || race.phase === "racing",
    readyInfo: (isPhone) => readyCount(race, isPhone),
    canStart: () => race.cars.size > 0,

    start() {
      if (race.phase !== "lobby" && race.phase !== "results") return false;
      // The most-voted track wins (a random one of the tied leaders); then everyone votes afresh.
      const id = chooseTrackId(race);
      if (id !== race.track.id) setTrack(race, trackById(id));
      race.votes.clear();
      // Bots fill any empty grid slots (a fresh set each race).
      fillGrid(race, addCar, race.settings.grid, race.settings.botSkill);
      const best = loadRecord(race.track.id);
      race.record = best ? { ...best, isNew: false } : null;
      return startCountdown(race);
    },
    toLobby() {
      backToLobby(race);
      renderTracks();
    },

    step(dt) {
      step(race, dt);
      for (const ev of race.events) react(ev);
      return race.events.slice();
    },
    timeScale: () => (slowmo > 0 ? SLOWMO_RATE : 1),

    frame(dt, events) {
      slowmo = Math.max(0, slowmo - dt);
      renderer?.frame(race, dt, events);
      audio.update(race, events);
    },

    // What one phone shows: its car, the phase, its place, items and the lobby picks.
    status(pid) {
      const car = race.cars.get(pid);
      if (!car) return null;
      const order = standings(race);
      return {
        color: car.color, model: car.model, ready: car.ready,
        tr: race.track.id, vote: race.votes.get(pid) ?? null, tv: voteCounts(race),
        ph: race.phase, cd: Math.ceil(race.countdown),
        lap: car.lap, place: order.indexOf(car) + 1, of: order.length,
        fin: car.finished, cool: Math.ceil(car.cooldown), item: car.item,
        taken: takenColors(race, pid),
      };
    },

    snapshot: (events, ts) => encoder.encode(race, events, ts),
    forceFull: () => encoder.forceFull(),
    players: () => playerCards(race),
    renderHud: (el) => renderHud(el, race),
    renderResults: (el) => renderResults(el, race),
    labels: {
      eyebrow: "Race finished", again: "Race again", start: "Start race",
      lobbyTitle: "Pick a car on your phone, then tap READY",
      lobbyHint: "Up to 8 players. Hold the phone sideways and tilt it like a steering wheel; tap BOOST, hold it in corners to drift.",
      keysHint: "Keys 1: ← → to steer, ↑ to boost (hold to drift), ↓ to use an item. Keys 2: A D, W, S.",
    },
    save: () => serializeRace(race),
    setLowGraphics(on) { low = on; renderer?.setLow(on); },

    destroy() {
      ready.then(() => renderer?.app.destroy(true, { children: true })).catch(() => {});
      audio.close();
      ctx.lobbyEl.innerHTML = "";
      ctx.resultsExtra.innerHTML = "";
    },
  };
}
