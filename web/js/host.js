// The laptop: runs the race, takes input from phones, sends the picture to remote screens.
import { connect, makeRoomCode, cleanCode, isRoomCode } from "./net.js";
import { withRelayParam } from "./config.js";
import {
  createRace, addCar, removeCar, startCountdown, backToLobby, step, standings,
  pickCar, setReady, readyCount, everyoneReady, takenColors, AUTO_START_SECONDS,
  TRACK_LIST, trackById, setTrack, voteTrack, voteCounts, previewTrackId, chooseTrackId, HOST_VOTER, fillGrid,
} from "./sim/index.js";
import { trackPreviewSvg } from "./render/track-preview.js";
import { SnapshotEncoder } from "./sim/snapshot.js";
import { Pinger } from "./pinger.js";
import { registerSiteWorker } from "./site-worker.js";
import { startAnalytics } from "./analytics.js";

registerSiteWorker();
startAnalytics();
import { saveRace, loadSaved, restoreRace } from "./host-resume.js";
import { loadRaceSettings, bindRaceSettings } from "./race-settings.js";
import { loadRecord, offerLap } from "./records.js";
import { createRenderer } from "./render/renderer.js";
import { bindToggle } from "./render/settings.js";
import { GameAudio, unlockOnFirstGesture } from "./render/audio.js";
import { DEBUG } from "./render/debug.js";
import {
  $, renderQr, controllerLink, screenLink, renderPlayers, renderHud, renderResults, setStatus, showFatal,
} from "./ui.js";

// Keep the same room code if the page is reloaded, so phones reconnect on their own.
const params = new URLSearchParams(location.search);
let room = cleanCode(params.get("room"));
if (!isRoomCode(room)) {
  room = makeRoomCode();
  params.set("room", room);
  history.replaceState(null, "", `${location.pathname}?${params}`);
}

const race = createRace();
race.settings = loadRaceSettings();
// Reloaded mid-game? Put the race back the way it was (see host-resume.js).
const saved = loadSaved(room);
if (saved) restoreRace(race, saved);
bindRaceSettings(document.getElementById("race-settings"), race.settings);
if (DEBUG) window.__couch = { race }; // ?debug: lets you (and tests) poke the live race from the console

// The renderer starts up asynchronously (it needs the GPU); the race runs either way.
let renderer = null;
bindToggle($("#shake-toggle"), "shake", (on) => `Screen shake: ${on ? "on" : "off"}`);
const audio = new GameAudio();
unlockOnFirstGesture(audio); // browsers only allow sound after a click or key press
bindToggle($("#sound-toggle"), "sound", (on) => `Sound: ${on ? "on" : "off"}`, (on) => audio.setEnabled(on));
createRenderer($("#game"))
  .then((r) => { renderer = r; })
  .catch((err) => showFatal("This browser couldn't start the game graphics (WebGL). Try Chrome, Edge, Firefox or Safari.", err));

// ---------- Join info ----------
const joinUrl = withRelayParam(controllerLink(room).toString());
const watchUrl = withRelayParam(screenLink(room).toString());
$("#room-code").textContent = room;
$("#corner-code").textContent = room;
$("#join-url").textContent = joinUrl.replace(/^https?:\/\//, "");
renderQr($("#qr"), joinUrl);
renderQr($("#qr-mini"), joinUrl);

$("#copy-invite").addEventListener("click", async () => {
  const btn = $("#copy-invite");
  try {
    await navigator.clipboard.writeText(watchUrl);
    btn.textContent = "Link copied";
  } catch {
    prompt("Send this link to a friend far away:", watchUrl);
  }
  setTimeout(() => (btn.textContent = "Copy invite link"), 2000);
});

// ---------- Network ----------
const pinger = new Pinger((m) => net.send(m), (rtt) => setStatus($("#status"), net.open ? "open" : "closed", rtt));
const net = connect({
  room,
  role: "host",
  onStatus: (s, code) => {
    setStatus($("#status"), s);
    if (s === "open") pinger.start();
    if (code === 4000) {
      $("#status").textContent = "this room was opened somewhere else";
    }
    if (code === 4004) showFatal("This page is out of date. Please refresh it to keep playing.");
  },
  onMessage: (msg) => {
    if (msg.t === "welcome" && saved) {
      // The relay tells us who's still here straight after this. Anyone it doesn't mention left
      // while we were away: drop them (mid-race they keep their car, like any dropped player).
      setTimeout(() => {
        for (const car of [...race.cars.values()]) if (car.kind === "phone" && !car.connected) removeCar(race, car.pid);
        lobbyChanged();
      }, 3000);
    } else if (msg.t === "join") {
      const isNew = !race.cars.has(msg.pid);
      addCar(race, msg.pid, msg.name);
      if (isNew && race.phase === "lobby") audio.join(); // a little "ding-ding" for each new player
      lobbyChanged();
    } else if (msg.t === "pong") {
      pinger.pong(msg.id);
    } else if (msg.t === "screenJoin") {
      screenCount = msg.n ?? screenCount + 1;
      encoder.forceFull(); // a new remote screen needs the whole picture, not a delta
    } else if (msg.t === "screens") {
      screenCount = msg.n;
    } else if (msg.t === "leave") {
      removeCar(race, msg.pid);
      lobbyChanged();
    } else if (msg.from && msg.m) {
      onPlayerMessage(msg.from, msg.m);
    }
  },
});

function onPlayerMessage(pid, m) {
  const car = race.cars.get(pid);
  if (!car) return;
  if (m.t === "in") {
    car.steer = Math.max(-1, Math.min(1, (m.s || 0) / 100));
    car.boostHeld = !!m.h;
    if (m.b) car.boostPress = true;
  } else if (m.t === "use") {
    car.wantUse = true;
  } else if (m.t === "ping") {
    toPhone(pid, { t: "pong", id: m.id }); // the phone times this to show its connection dot
    if (Number.isFinite(m.rtt) && car.ping !== m.rtt) {
      car.ping = m.rtt; // the phone's last measurement, shown on its player card
      if (race.phase === "lobby") renderPlayers($("#players"), race);
    }
  } else if (m.t === "pick") {
    // The host decides: a refused pick still gets an answer, so the phone shows the real colour.
    if (pickCar(race, pid, { color: m.color, model: m.model })) lobbyChanged();
    else tellPlayer(pid);
  } else if (m.t === "ready") {
    if (setReady(race, pid, m.on)) lobbyChanged();
  } else if (m.t === "vote") {
    if (voteTrack(race, pid, m.id)) votesChanged();
  } else if (m.t === "start") {
    // In the lobby, phones use Ready. Anyone can restart from the results screen.
    if (race.phase === "results") startRace();
  }
}

// Something in the lobby changed: redraw the player cards and update every phone.
function lobbyChanged() {
  renderPlayers($("#players"), race);
  renderTracks();
  for (const pid of race.cars.keys()) tellPlayer(pid);
}

// ---------- Track picker: the host's click and every phone's vote count once ----------
const trackButtons = new Map();
for (const track of TRACK_LIST) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = "track-card secondary";
  b.innerHTML = `${trackPreviewSvg(track)}<span class="track-name">${track.name}</span>
    <span class="track-blurb">${track.blurb}</span><span class="votes"></span>`;
  b.addEventListener("click", () => { if (voteTrack(race, HOST_VOTER, track.id)) votesChanged(); });
  $("#tracks").append(b);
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
  lobbyChanged();
}

// Only phone players get messages (keyboard players and bots live on this laptop).
const isPhone = (pid) => race.cars.get(pid)?.kind === "phone";

// Sends a message to one phone. Keyboard players have no phone, so we don't spend relay
// messages on them (every message the host sends counts toward the relay's free budget).
function toPhone(pid, m) {
  if (!isPhone(pid)) return;
  net.send({ to: pid, m });
}

// Tells one phone everything it shows: its car, the phase, its place, and lobby progress.
function tellPlayer(pid) {
  const car = race.cars.get(pid);
  if (!car) return;
  const order = standings(race);
  const rc = readyCount(race, isPhone);
  toPhone(pid, {
    t: "you", color: car.color, model: car.model, ready: car.ready,
    tr: race.track.id, vote: race.votes.get(pid) ?? null, tv: voteCounts(race),
    ph: race.phase, cd: Math.ceil(race.countdown),
    lap: car.lap, place: order.indexOf(car) + 1, of: order.length,
    fin: car.finished, cool: Math.ceil(car.cooldown), item: car.item,
    taken: takenColors(race, pid), rc: rc.ready, pc: rc.total, as: autoStartLeft(),
  });
}

// ---------- Ready-up: start 3 seconds after every phone player is ready ----------
let autoStartAt = 0; // when to start (performance.now() ms), 0 = not counting down
let shownAutoStart = -1;
const autoStartLeft = () => (autoStartAt ? Math.max(1, Math.ceil((autoStartAt - performance.now()) / 1000)) : 0);

function updateAutoStart(now) {
  if (race.phase !== "lobby" || !everyoneReady(race, isPhone)) autoStartAt = 0;
  else if (!autoStartAt) autoStartAt = now + AUTO_START_SECONDS * 1000;
  else if (now >= autoStartAt) { autoStartAt = 0; startRace(); }

  // Tell the phones and the lobby each time the "starting in" number changes.
  const left = autoStartLeft();
  if (left !== shownAutoStart) {
    shownAutoStart = left;
    for (const pid of race.cars.keys()) tellPlayer(pid);
  }
  const { ready, total } = readyCount(race, isPhone);
  let text = "";
  if (left) text = `Everyone's ready! Starting in ${left}…`;
  else if (total) text = `${ready} of ${total} ready. The race starts when everyone taps READY, or press Start race.`;
  if ($("#ready-status").textContent !== text) $("#ready-status").textContent = text;
}

function startRace() {
  if (race.phase !== "lobby" && race.phase !== "results") return;
  // The most-voted track wins (a random one of the tied leaders); then everyone votes afresh.
  const id = chooseTrackId(race);
  if (id !== race.track.id) setTrack(race, trackById(id));
  race.votes.clear();
  // Bots fill any empty grid slots (a fresh set each race).
  fillGrid(race, addCar, race.settings.grid, race.settings.botSkill);
  const best = loadRecord(race.track.id);
  race.record = best ? { ...best, isNew: false } : null;
  if (startCountdown(race)) updateOverlays();
}

// ---------- Keyboard players (for testing without phones) ----------
const keyboardPlayers = [
  { pid: "kb1", name: "Keys 1", left: "ArrowLeft", right: "ArrowRight", boost: "ArrowUp", use: "ArrowDown" },
  { pid: "kb2", name: "Keys 2", left: "KeyA", right: "KeyD", boost: "KeyW", use: "KeyS" },
];
let keyboardCount = 0;
if (saved?.keyboardCount) {
  keyboardCount = saved.keyboardCount;
  $("#keys-hint").classList.remove("hidden");
  if (keyboardCount >= keyboardPlayers.length) $("#add-keyboard").disabled = true;
}
const keys = new Set();
addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.target.closest?.("select, input")) return; // typing or choosing in the lobby menus
  if (e.code === "Enter" || (e.code === "Space" && e.target === document.body)) { e.preventDefault(); startRace(); }
  else if (e.code === "Escape" && race.phase === "results") { backToLobby(race); updateOverlays(); }
  else if (e.code === "KeyK" && race.phase === "lobby") $("#add-keyboard").click();
  else if (e.code === "KeyM") $("#sound-toggle").click();
  else if (e.code === "KeyF") toggleFullscreen();
});
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
addEventListener("keyup", (e) => keys.delete(e.code));
$("#add-keyboard").addEventListener("click", () => {
  if (keyboardCount >= keyboardPlayers.length) return;
  const kp = keyboardPlayers[keyboardCount++];
  addCar(race, kp.pid, kp.name, "keys");
  renderPlayers($("#players"), race);
  if (keyboardCount >= keyboardPlayers.length) $("#add-keyboard").disabled = true;
  $("#keys-hint").classList.remove("hidden");
});
function readKeyboard() {
  for (const kp of keyboardPlayers.slice(0, keyboardCount)) {
    const car = race.cars.get(kp.pid);
    if (!car) continue;
    car.steer = (keys.has(kp.right) ? 1 : 0) - (keys.has(kp.left) ? 1 : 0);
    const held = keys.has(kp.boost);
    if (held && !car.boostHeld) car.boostPress = true; // the moment the key goes down
    car.boostHeld = held;
    if (keys.has(kp.use)) car.wantUse = true;
  }
}

$("#start").addEventListener("click", startRace);
$("#again").addEventListener("click", startRace);
$("#to-lobby").addEventListener("click", () => { backToLobby(race); updateOverlays(); });
// Change track: back to the lobby with the track picker ready to choose from.
$("#change-track").addEventListener("click", () => {
  backToLobby(race);
  updateOverlays();
  $("#tracks .track-card[aria-pressed='true']")?.focus();
});

// ---------- Main loop ----------
let lastPhase = "";
function updateOverlays() {
  const inLobby = race.phase === "lobby";
  renderTracks();
  $("#lobby").classList.toggle("hidden", !inLobby);
  $("#corner").classList.toggle("hidden", inLobby);
  $("#start").disabled = race.cars.size === 0;
  renderPlayers($("#players"), race);
  renderResults($("#results"), $("#results-list"), race);
}

let last = performance.now();
let acc = 0;
let netAcc = 0;
let playerAcc = 0;
const DT = 1 / 60;
// Slow motion when the winner crosses the line: the physics runs at SLOWMO_RATE of real time.
const SLOWMO_SECONDS = 1.4;
const SLOWMO_RATE = 0.3;
let slowmo = 0;
let screenEvents = []; // events waiting to go out with the next snapshot to remote screens
const encoder = new SnapshotEncoder(); // full snapshot once a second, small deltas in between
// Snapshots only go out while a remote screen is watching: on a single couch nobody needs them,
// and every message counts toward the relay's free daily budget.
let screenCount = 0;

function frame(now) {
  let elapsed = Math.min(0.1, (now - last) / 1000);
  last = now;
  acc += slowmo > 0 ? elapsed * SLOWMO_RATE : elapsed;
  slowmo = Math.max(0, slowmo - elapsed);
  readKeyboard();
  const frameEvents = []; // everything that happened during this frame's physics steps
  while (acc >= DT) {
    step(race, DT);
    for (const ev of race.events) {
      frameEvents.push(ev);
      screenEvents.push(ev);
      if (ev.kind === "bump") {
        for (const pid of [ev.pid, ev.other]) toPhone(pid, { t: "buzz", k: "bump" });
      } else if (ev.kind === "boost" || ev.kind === "driftBoost") toPhone(ev.pid, { t: "buzz", k: "boost" });
      else if (ev.kind === "finish" || ev.kind === "lap") { toPhone(ev.pid, { t: "buzz", k: ev.kind }); tellPlayer(ev.pid); }
      else if (ev.kind === "itemPick" || ev.kind === "itemUse") { tellPlayer(ev.pid); if (ev.kind === "itemPick") toPhone(ev.pid, { t: "buzz", k: "item" }); }
      else if (ev.kind === "spinOut") toPhone(ev.pid, { t: "buzz", k: "hit" });
      else if (ev.kind === "shieldBlock") toPhone(ev.pid, { t: "buzz", k: "bump" });
      if (ev.kind === "finish" && ev.place === 1) slowmo = SLOWMO_SECONDS;
      // A player's lap faster than this track's record becomes the new record.
      const lapper = ev.lapTime ? race.cars.get(ev.pid) : null;
      if (lapper && lapper.kind !== "bot" && offerLap(race.track.id, ev.lapTime, lapper.name)) {
        race.record = { time: ev.lapTime, name: lapper.name, isNew: true };
      }
    }
    acc -= DT;
  }

  if (race.phase !== lastPhase) {
    lastPhase = race.phase;
    updateOverlays();
    for (const pid of race.cars.keys()) tellPlayer(pid);
  }
  $("#start").disabled = race.cars.size === 0;
  updateAutoStart(now);
  if (audio.ready !== soundOn) { soundOn = audio.ready; $("#sound-hint").classList.toggle("hidden", soundOn); }

  renderer?.frame(race, elapsed, frameEvents);
  audio.update(race, frameEvents);
  renderHud($("#hud"), race);

  // Remote screens get the picture 15 times a second; phones get their status twice a second.
  netAcc += elapsed;
  playerAcc += elapsed;
  if (netAcc >= 1 / 15) {
    netAcc = 0;
    if (screenCount > 0) {
      // performance.timeOrigin + now keeps rising even if this page reloads (screens rely on that).
      net.send({ to: "screens", m: encoder.encode(race, screenEvents, performance.timeOrigin + now) });
    }
    screenEvents = [];
  }
  // During a race each phone's place and lap change all the time; in the lobby and results the
  // phones are told whenever something changes, so there's no need to repeat it.
  const racing = race.phase === "countdown" || race.phase === "racing";
  if (playerAcc >= 0.5) { playerAcc = 0; if (racing) for (const pid of race.cars.keys()) tellPlayer(pid); }
  saveAcc += elapsed;
  if (saveAcc >= 1) { saveAcc = 0; saveNow(); }

  requestAnimationFrame(frame);
}
let saveAcc = 0;
let soundOn = null; // shown as a hint until the browser lets us play sound
const saveNow = () => saveRace(race, room, { keyboardCount });
addEventListener("pagehide", saveNow); // one last save as the page goes away

updateOverlays();
requestAnimationFrame(frame);
