// The laptop: runs the race, takes input from phones, sends the picture to remote screens.
import { connect, makeRoomCode, cleanCode } from "./net.js";
import { withRelayParam } from "./config.js";
import { createRace, addCar, removeCar, startCountdown, backToLobby, step, snapshot, standings } from "./sim/index.js";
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
if (!room) {
  room = makeRoomCode();
  params.set("room", room);
  history.replaceState(null, "", `${location.pathname}?${params}`);
}

const race = createRace();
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
const net = connect({
  room,
  role: "host",
  onStatus: (s, code) => {
    setStatus($("#status"), s);
    if (code === 4000) {
      $("#status").textContent = "this room was opened somewhere else";
    }
  },
  onMessage: (msg) => {
    if (msg.t === "join") {
      addCar(race, msg.pid, msg.name);
      tellPlayer(msg.pid);
      renderPlayers($("#players"), race);
    } else if (msg.t === "leave") {
      removeCar(race, msg.pid);
      renderPlayers($("#players"), race);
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
    if (m.b) car.wantBoost = true;
  } else if (m.t === "start") {
    startRace();
  }
}

// Sends a message to one phone. Keyboard players have no phone, so we don't spend relay
// messages on them (every message the host sends counts toward the relay's free budget).
function toPhone(pid, m) {
  if (pid.startsWith("kb")) return;
  net.send({ to: pid, m });
}

// Tells one phone its colour, the phase and its place.
function tellPlayer(pid) {
  const car = race.cars.get(pid);
  if (!car) return;
  const order = standings(race);
  toPhone(pid, {
    t: "you", color: car.color, ph: race.phase, cd: Math.ceil(race.countdown),
    lap: car.lap, place: order.indexOf(car) + 1, of: order.length,
    fin: car.finished, cool: Math.ceil(car.cooldown),
  });
}

function startRace() {
  if (race.phase === "lobby" || race.phase === "results") {
    if (startCountdown(race)) updateOverlays();
  }
}

// ---------- Keyboard players (for testing without phones) ----------
const keyboardPlayers = [
  { pid: "kb1", name: "Keys 1", left: "ArrowLeft", right: "ArrowRight", boost: "ArrowUp" },
  { pid: "kb2", name: "Keys 2", left: "KeyA", right: "KeyD", boost: "KeyW" },
];
let keyboardCount = 0;
const keys = new Set();
addEventListener("keydown", (e) => {
  keys.add(e.code);
  if (e.code === "Enter" || (e.code === "Space" && e.target === document.body)) { e.preventDefault(); startRace(); }
  if (e.code === "Escape" && race.phase === "results") { backToLobby(race); updateOverlays(); }
});
addEventListener("keyup", (e) => keys.delete(e.code));
$("#add-keyboard").addEventListener("click", () => {
  if (keyboardCount >= keyboardPlayers.length) return;
  const kp = keyboardPlayers[keyboardCount++];
  addCar(race, kp.pid, kp.name);
  renderPlayers($("#players"), race);
  if (keyboardCount >= keyboardPlayers.length) $("#add-keyboard").disabled = true;
  $("#keys-hint").classList.remove("hidden");
});
function readKeyboard() {
  for (const kp of keyboardPlayers.slice(0, keyboardCount)) {
    const car = race.cars.get(kp.pid);
    if (!car) continue;
    car.steer = (keys.has(kp.right) ? 1 : 0) - (keys.has(kp.left) ? 1 : 0);
    if (keys.has(kp.boost)) car.wantBoost = true;
  }
}

$("#start").addEventListener("click", startRace);
$("#again").addEventListener("click", startRace);
$("#to-lobby").addEventListener("click", () => { backToLobby(race); updateOverlays(); });

// ---------- Main loop ----------
let lastPhase = "";
function updateOverlays() {
  const inLobby = race.phase === "lobby";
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
      } else if (ev.kind === "boost") toPhone(ev.pid, { t: "buzz", k: "boost" });
      else if (ev.kind === "finish" || ev.kind === "lap") { toPhone(ev.pid, { t: "buzz", k: ev.kind }); tellPlayer(ev.pid); }
      if (ev.kind === "finish" && ev.place === 1) slowmo = SLOWMO_SECONDS;
    }
    acc -= DT;
  }

  if (race.phase !== lastPhase) {
    lastPhase = race.phase;
    updateOverlays();
    for (const pid of race.cars.keys()) tellPlayer(pid);
  }
  $("#start").disabled = race.cars.size === 0;

  renderer?.frame(race, elapsed, frameEvents);
  audio.update(race, frameEvents);
  renderHud($("#hud"), race);

  // Remote screens get the picture 15 times a second; phones get their status twice a second.
  netAcc += elapsed;
  playerAcc += elapsed;
  if (netAcc >= 1 / 15) {
    netAcc = 0;
    net.send({ to: "screens", m: snapshot(race, screenEvents) });
    screenEvents = [];
  }
  if (playerAcc >= 0.5) { playerAcc = 0; for (const pid of race.cars.keys()) tellPlayer(pid); }

  requestAnimationFrame(frame);
}
updateOverlays();
requestAnimationFrame(frame);
