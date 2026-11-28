// The big screen (laptop or TV). This file is the platform part, the same for every game: the room
// and its QR code, the relay connection, players joining and leaving, ready-up, keyboard players,
// shortcuts, the fixed-step main loop, and what goes out to phones and remote screens.
// The game itself is a "session" from web/js/games/ (see games/index.js for what it provides).
import { connect, makeRoomCode, cleanCode, isRoomCode } from "./net.js";
import { withRelayParam } from "./config.js";
import { AUTO_START_SECONDS } from "./sim/constants.js";
import { GAMES, gameById } from "./games/index.js";
import { Pinger } from "./pinger.js";
import { registerSiteWorker } from "./site-worker.js";
import { startAnalytics } from "./analytics.js";
import { saveSession, loadSession } from "./host-resume.js";
import { bindToggle, settings } from "./render/settings.js";
import { createQuality } from "./render/quality.js";
import { Captions } from "./render/captions.js";
import { Music } from "./render/music.js";
import { DEBUG } from "./render/debug.js";
import { $, renderQr, controllerLink, screenLink, renderPlayers, setStatus, showFatal, showProblem, hideProblem, watchConnection } from "./ui.js";

window.__caStarted = true; // the page's script runs: no "old browser" message (see the HTML)

registerSiteWorker();
startAnalytics();

// Keep the same room code if the page is reloaded, so phones reconnect on their own.
const params = new URLSearchParams(location.search);
let room = cleanCode(params.get("room"));
if (!isRoomCode(room)) {
  room = makeRoomCode();
  params.set("room", room);
  history.replaceState(null, "", `${location.pathname}?${params}`);
}

// ---------- The game ----------
// Reloaded mid-game? Put it back the way it was (see host-resume.js).
const saved = loadSession(room);
let game = gameById(saved?.game ?? params.get("game"));
let session = null;
const pings = new Map(); // pid -> the phone's last round trip, for its player card

// What a game gets from the platform.
const ctx = {
  get canvas() { return freshCanvas(); },
  lobbyEl: $("#game-lobby"),
  resultsExtra: $("#results-extra"),
  toPhone,
  tellPlayer,
  lobbyChanged,
  backToLobby,
};

// Every game gets its own <canvas> (a WebGL canvas can't be handed from one renderer to another).
function freshCanvas() {
  const old = $("#game");
  const c = document.createElement("canvas");
  c.id = "game";
  c.setAttribute("aria-label", `${game.meta.name}, the game`);
  old.replaceWith(c);
  return c;
}

function startSession(data) {
  session = game.createHost(ctx, data);
  session.ready.catch((err) => showFatal("This browser couldn't start the game graphics (WebGL). Try Chrome, Edge, Firefox or Safari.", err));
  session.audio.setEnabled(settings.sound);
  session.setLowGraphics(quality.low);
  if (DEBUG) window.__couch = { get race() { return session.state; }, get session() { return session; }, get quality() { return quality.label(); } };
  document.body.dataset.game = game.meta.id;
  $("#start").textContent = session.labels.start;
  $("#again").textContent = session.labels.again;
  $("#results-eyebrow").textContent = session.labels.eyebrow;
  $("#lobby-game-name").textContent = game.meta.name;
  $("#lobby-title").textContent = session.labels.lobbyTitle;
  $("#lobby-hint").textContent = session.labels.lobbyHint;
  $("#keys-hint").textContent = session.labels.keysHint;
  updateKeyboardUi();
}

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

// ---------- Sound, shake, graphics ----------
bindToggle($("#shake-toggle"), "shake", (on) => `Screen shake: ${on ? "on" : "off"}`);
// Switches to low graphics by itself if frames are slow (see render/quality.js).
const quality = createQuality($("#graphics-toggle"), (low) => session?.setLowGraphics(low));
// Words for the sound cues, for anyone who can't hear them (off until switched on).
const captions = new Captions($("#captions"));
bindToggle($("#captions-toggle"), "captions", (on) => `Captions: ${on ? "on" : "off"}`, (on) => { if (!on) captions.clear(); });
bindToggle($("#sound-toggle"), "sound", (on) => `Sound: ${on ? "on" : "off"}`, (on) => session.audio.setEnabled(on));
// Background music (made in code): relaxed in the lobby, driving while playing.
const music = new Music();
music.setEnabled(settings.music);
bindToggle($("#music-toggle"), "music", (on) => `Music: ${on ? "on" : "off"}`, (on) => music.setEnabled(on));
// Browsers only allow sound after a click or key press.
for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => { session.audio.unlock(); music.unlock(); }, { passive: true });

// ---------- Network ----------
// The relay can't be reached (no internet, or it's down): say so, and that it keeps trying.
const relayWatch = watchConnection(
  () => showProblem("Can't reach the game server, so phones can't join right now. Check this computer's internet connection; it keeps trying by itself. Keyboard players still work."),
  hideProblem,
);
const pinger = new Pinger((m) => net.send(m), (rtt) => setStatus($("#status"), net.open ? "open" : "closed", rtt));
const net = connect({
  room,
  role: "host",
  onStatus: (s, code) => {
    setStatus($("#status"), s);
    if (s === "open") pinger.start();
    relayWatch(s);
    if (code === 4000) {
      $("#status").textContent = "open on another screen";
      showProblem("This room is now open on another screen, so phones talk to that one.", { href: "host.html", text: "Start a new room" });
    }
    if (code === 4004) showFatal("This page is out of date. Please refresh it to keep playing.");
  },
  onMessage: (msg) => {
    if (msg.t === "welcome" && saved) {
      // The relay tells us who's still here straight after this. Anyone it doesn't mention left
      // while we were away: drop them (mid-game they keep their place, like any dropped player).
      setTimeout(() => {
        for (const p of session.players()) if (p.kind === "phone" && !p.connected) session.leave(p.pid);
        lobbyChanged();
      }, 3000);
    } else if (msg.t === "join") {
      kinds.set(msg.pid, "phone");
      names.set(msg.pid, msg.name);
      const isNew = session.join(msg.pid, msg.name, "phone");
      if (isNew && session.phase() === "lobby") {
        session.audio.join?.(); // a little "ding-ding" for each new player
        if (settings.captions) captions.show(`Ding: ${msg.name} joined`);
      }
      lobbyChanged();
    } else if (msg.t === "pong") {
      pinger.pong(msg.id);
    } else if (msg.t === "screenJoin") {
      screenCount = msg.n ?? screenCount + 1;
      session.forceFull(); // a new remote screen needs the whole picture, not a delta
    } else if (msg.t === "screens") {
      screenCount = msg.n;
    } else if (msg.t === "leave") {
      session.leave(msg.pid);
      if (session.phase() === "lobby") kinds.delete(msg.pid); // mid-game they keep their place
      lobbyChanged();
    } else if (msg.from && msg.m) {
      onPlayerMessage(msg.from, msg.m);
    }
  },
});

function onPlayerMessage(pid, m) {
  if (m.t === "ping") {
    toPhone(pid, { t: "pong", id: m.id }); // the phone times this to show its connection dot
    if (Number.isFinite(m.rtt) && pings.get(pid) !== m.rtt) {
      pings.set(pid, m.rtt); // the phone's last measurement, shown on its player card
      if (session.phase() === "lobby") renderLobbyPlayers();
    }
  } else if (m.t === "start") {
    // In the lobby, phones use Ready. Anyone can restart from the results screen.
    if (session.phase() === "results") startGame();
  } else {
    session.message(pid, m);
  }
}

// Who's who: phone players get messages; keyboard players and bots live on this laptop.
const kinds = new Map(); // pid -> "phone" | "keys"
const names = new Map(); // pid -> name, to carry players over when the game changes
const isPhone = (pid) => kinds.get(pid) === "phone";

// Sends a message to one phone. Keyboard players have no phone, so we don't spend relay
// messages on them (every message the host sends counts toward the relay's free budget).
function toPhone(pid, m) {
  if (!isPhone(pid)) return;
  net.send({ to: pid, m });
}

// Tells one phone everything it shows: the game, its own state in it, and lobby progress.
function tellPlayer(pid) {
  const status = session.status(pid);
  if (!status) return;
  const rc = session.readyInfo(isPhone);
  toPhone(pid, { t: "you", g: game.meta.id, ...status, rc: rc.ready, pc: rc.total, as: autoStartLeft() });
}

function renderLobbyPlayers() {
  renderPlayers($("#players"), session.players().map((p) => ({ ...p, ping: pings.get(p.pid) })));
}

// Something in the lobby changed: redraw the player cards and update every phone.
function lobbyChanged() {
  renderLobbyPlayers();
  for (const pid of kinds.keys()) tellPlayer(pid);
}

// ---------- Ready-up: start 3 seconds after every phone player is ready ----------
let autoStartAt = 0; // when to start (performance.now() ms), 0 = not counting down
let shownAutoStart = -1;
const autoStartLeft = () => (autoStartAt ? Math.max(1, Math.ceil((autoStartAt - performance.now()) / 1000)) : 0);

function updateAutoStart(now) {
  const { ready, total } = session.readyInfo(isPhone);
  const everyone = total > 0 && ready === total;
  if (session.phase() !== "lobby" || !everyone) autoStartAt = 0;
  else if (!autoStartAt) autoStartAt = now + AUTO_START_SECONDS * 1000;
  else if (now >= autoStartAt) { autoStartAt = 0; startGame(); }

  // Tell the phones and the lobby each time the "starting in" number changes.
  const left = autoStartLeft();
  if (left !== shownAutoStart) {
    shownAutoStart = left;
    for (const pid of kinds.keys()) tellPlayer(pid);
  }
  let text = "";
  if (left) text = `Everyone's ready! Starting in ${left}…`;
  else if (total) text = `${ready} of ${total} ready. The game starts when everyone taps READY, or press ${session.labels.start}.`;
  if ($("#ready-status").textContent !== text) $("#ready-status").textContent = text;
}

// ---------- Game picker (lobby only) ----------
// Everyone comes along to the new game; phones switch their controls when the host tells them.
function renderGamePicker() {
  $("#game-picker").innerHTML = GAMES.map((g) => `<button type="button" class="game-chip secondary" data-game="${g.meta.id}" aria-pressed="${g === game}">${g.meta.name}</button>`).join("");
  $("#game-picker").classList.toggle("hidden", GAMES.length < 2);
}
$("#game-picker").addEventListener("click", (e) => {
  const id = e.target.closest("[data-game]")?.dataset.game;
  if (id) switchGame(id);
});
function switchGame(id) {
  if (session.phase() !== "lobby" || id === game.meta.id) return;
  session.destroy();
  game = gameById(id);
  startSession();
  // People come along; computer players belong to the old game and stay behind.
  for (const [pid, kind] of kinds) if (kind !== "bot") session.join(pid, names.get(pid), kind);
  const url = new URLSearchParams(location.search);
  url.set("game", id);
  history.replaceState(null, "", `${location.pathname}?${url}`);
  renderGamePicker();
  updateOverlays();
  lobbyChanged(); // tells every phone the new game
  session.forceFull();
}

function startGame() {
  if (session.start()) updateOverlays();
}

function backToLobby() {
  session.toLobby();
  updateOverlays();
}

// ---------- Keyboard players (for testing without phones) ----------
const keyboardPlayers = [
  { pid: "kb1", name: "Keys 1", left: "ArrowLeft", right: "ArrowRight", up: "ArrowUp", down: "ArrowDown" },
  { pid: "kb2", name: "Keys 2", left: "KeyA", right: "KeyD", up: "KeyW", down: "KeyS" },
];
let keyboardCount = saved?.keyboardCount ?? 0;
const keys = new Set();
addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.target.closest?.("select, input")) return; // typing or choosing in the lobby menus
  if (e.code === "Enter" || (e.code === "Space" && e.target === document.body)) { e.preventDefault(); startGame(); }
  else if (e.code === "Escape" && session.phase() === "results") backToLobby();
  else if (e.code === "KeyK" && session.phase() === "lobby") $("#add-keyboard").click();
  else if (e.code === "KeyM") $("#sound-toggle").click();
  else if (e.code === "KeyF") toggleFullscreen();
});
addEventListener("keyup", (e) => keys.delete(e.code));
function toggleFullscreen() {
  if (document.fullscreenElement) document.exitFullscreen?.().catch(() => {});
  else document.documentElement.requestFullscreen?.().catch(() => {});
}
function addKeyboardPlayer(kp) {
  kinds.set(kp.pid, "keys");
  names.set(kp.pid, kp.name);
  session.join(kp.pid, kp.name, "keys");
}
$("#add-keyboard").addEventListener("click", () => {
  if (keyboardCount >= keyboardPlayers.length) return;
  addKeyboardPlayer(keyboardPlayers[keyboardCount++]);
  renderLobbyPlayers();
  updateKeyboardUi();
});
function updateKeyboardUi() {
  // A game can do without keyboard players (nobody can draw a picture with arrow keys).
  const allowed = session.labels.keyboard !== false;
  $("#add-keyboard").classList.toggle("hidden", !allowed);
  $("#add-keyboard").disabled = !allowed || keyboardCount >= keyboardPlayers.length;
  $("#keys-hint").classList.toggle("hidden", !allowed || keyboardCount === 0);
}

$("#start").addEventListener("click", startGame);
$("#again").addEventListener("click", startGame);
$("#to-lobby").addEventListener("click", backToLobby);

// ---------- Overlays ----------
function updateOverlays() {
  const phase = session.phase();
  $("#lobby").classList.toggle("hidden", phase !== "lobby");
  $("#corner").classList.toggle("hidden", phase === "lobby");
  $("#results").classList.toggle("hidden", phase !== "results");
  $("#start").disabled = !session.canStart();
  renderLobbyPlayers();
  if (phase === "results") session.renderResults($("#game-results"));
}

// ---------- Main loop ----------
let last = performance.now();
let acc = 0;
let netAcc = 0;
let playerAcc = 0;
let saveAcc = 0;
const DT = 1 / 60;
let lastPhase = "";
let screenEvents = []; // events waiting to go out with the next snapshot to remote screens
// Snapshots only go out while a remote screen is watching: on a single couch nobody needs them,
// and every message counts toward the relay's free daily budget.
let screenCount = 0;
let soundOn = null; // shown as a hint until the browser lets us play sound

function frame(now) {
  const gap = (now - last) / 1000; // real seconds since the last frame
  const elapsed = Math.min(0.1, gap); // the game never jumps more than this in one frame
  last = now;
  quality.tick(gap);
  acc += elapsed * session.timeScale();
  session.keyboard(keys, keyboardPlayers.slice(0, keyboardCount));
  const frameEvents = []; // everything that happened during this frame's physics steps
  while (acc >= DT) {
    frameEvents.push(...session.step(DT));
    acc -= DT;
  }
  screenEvents.push(...frameEvents);

  const phase = session.phase();
  if (phase !== lastPhase) {
    lastPhase = phase;
    updateOverlays();
    for (const pid of kinds.keys()) tellPlayer(pid);
  }
  $("#start").disabled = !session.canStart();
  updateAutoStart(now);
  if (session.audio.ready !== soundOn) { soundOn = session.audio.ready; $("#sound-hint").classList.toggle("hidden", soundOn); }

  // acc / DT: how far we are between the last physics step and the next, so the picture can be
  // drawn smoothly in between on screens faster than 60 Hz.
  session.frame(elapsed, frameEvents, Math.min(1, acc / DT));
  if (settings.captions) for (const text of session.audio.cues(session.state, frameEvents)) captions.show(text);
  captions.update();
  session.renderHud($("#hud"));
  music.setMood(session.playing() ? "drive" : "lounge", session.intensity?.() ?? 0);

  // Remote screens get the picture 15 times a second; phones get their status twice a second.
  netAcc += elapsed;
  playerAcc += elapsed;
  if (netAcc >= 1 / 15) {
    netAcc = 0;
    if (screenCount > 0) {
      // performance.timeOrigin + now keeps rising even if this page reloads (screens rely on that).
      const m = session.snapshot(screenEvents, performance.timeOrigin + now);
      net.send({ to: "screens", m: { ...m, g: game.meta.id } });
    }
    screenEvents = [];
  }
  // While playing, each phone's own state changes all the time; in the lobby and results the
  // phones are told whenever something changes, so there's no need to repeat it.
  if (playerAcc >= 0.5) { playerAcc = 0; if (session.playing()) for (const pid of kinds.keys()) tellPlayer(pid); }
  saveAcc += elapsed;
  if (saveAcc >= 1) { saveAcc = 0; saveNow(); }

  requestAnimationFrame(frame);
}
const saveNow = () => saveSession(room, { game: game.meta.id, state: session.save(), keyboardCount });
addEventListener("pagehide", saveNow); // one last save as the page goes away

startSession(saved?.state);
if (saved) {
  for (const p of session.players()) { kinds.set(p.pid, p.kind === "bot" ? "bot" : p.kind); names.set(p.pid, p.name); }
}
updateKeyboardUi();
renderGamePicker();
updateOverlays();
requestAnimationFrame(frame);
