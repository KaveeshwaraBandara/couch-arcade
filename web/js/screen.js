// A remote screen: shows the host's race live, for friends who are far away.
import { connect, cleanCode, isRoomCode } from "./net.js";
import { withRelayParam } from "./config.js";
import { eventsFromSnapshot, createRace } from "./sim/index.js";
import { SnapshotDecoder } from "./sim/snapshot.js";
import { SnapshotBuffer } from "./snapshot-buffer.js";
import { Pinger } from "./pinger.js";
import { registerSiteWorker } from "./site-worker.js";
import { startAnalytics } from "./analytics.js";

registerSiteWorker();
startAnalytics();
import { createRenderer } from "./render/renderer.js";
import { bindToggle } from "./render/settings.js";
import { GameAudio, unlockOnFirstGesture } from "./render/audio.js";
import { $, renderQr, controllerLink, renderPlayers, renderHud, renderResults, setStatus, showFatal } from "./ui.js";

const room = cleanCode(new URLSearchParams(location.search).get("room"));
if (!isRoomCode(room)) location.replace("index.html");

let renderer = null;
bindToggle($("#shake-toggle"), "shake", (on) => `Screen shake: ${on ? "on" : "off"}`);
const audio = new GameAudio();
unlockOnFirstGesture(audio); // browsers only allow sound after a click or key press
bindToggle($("#sound-toggle"), "sound", (on) => `Sound: ${on ? "on" : "off"}`, (on) => audio.setEnabled(on));
createRenderer($("#game"))
  .then((r) => { renderer = r; })
  .catch((err) => showFatal("This browser couldn't start the game graphics (WebGL). Try Chrome, Edge, Firefox or Safari.", err));

const joinUrl = withRelayParam(controllerLink(room).toString());
$("#room-code").textContent = room;
$("#corner-code").textContent = room;
$("#join-url").textContent = joinUrl.replace(/^https?:\/\//, "");
renderQr($("#qr"), joinUrl);
renderQr($("#qr-mini"), joinUrl);

// Snapshots go into a buffer that plays the race ~100 ms in the past, smoothly (see snapshot-buffer.js).
const buffer = new SnapshotBuffer();
const decoder = new SnapshotDecoder(); // rebuilds the race from full snapshots + deltas
let latest = null; // the newest snapshot, for the lobby's player list
let lastPhase = "";

let pingMs = null;
const pinger = new Pinger((m) => conn.send(m), (rtt) => { pingMs = rtt; shownLink = ""; });
const conn = connect({
  room,
  role: "screen",
  onStatus: (s) => { setStatus($("#status"), s); if (s === "open") pinger.start(); },
  onMessage: (msg) => {
    if (msg.t === "pong") pinger.pong(msg.id);
    else if (msg.t === "error") showFatal(msg.reason);
    else if (msg.t === "welcome") setHost(msg.hasHost);
    else if (msg.t === "host") setHost(msg.online);
    else if (msg.t === "state") {
      const race = decoder.apply(msg);
      if (!race) return; // a delta from before our first full snapshot: wait for the next one
      latest = race;
      buffer.push(latest, msg.ts, performance.now(), eventsFromSnapshot(msg));
      setHost(true);
      renderPlayers($("#players"), latest);
    }
  },
});

function setHost(online) {
  $("#waiting").textContent = online
    ? "Waiting for the host to start the race."
    : "The host's computer isn't connected yet. Check the room code, or wait for them to open the game.";
}

function overlays(race) {
  const inLobby = race.phase === "lobby";
  $("#lobby").classList.toggle("hidden", !inLobby);
  $("#corner").classList.toggle("hidden", inLobby);
  renderResults($("#results"), $("#results-list"), race);
}

// The little "live" readout: how far behind the host this screen plays, and whether it's smooth.
let shownLink = "";
function showLink(state, delay) {
  const level = state === "live" ? (delay < 160 ? "good" : "ok") : state === "late" ? "ok" : "bad";
  const ping = pingMs === null ? "" : ` · ping ${Math.round(pingMs)} ms`;
  const text = state === "waiting" ? "Waiting for the race…" : state === "stalled" ? "Connection paused…" : `Live · ${Math.round(delay / 10) * 10} ms behind${ping}`;
  const key = `${level}|${text}`;
  if (key === shownLink) return;
  shownLink = key;
  $("#link").className = `link-pill ${level}`;
  $("#link").textContent = text;
}

const idle = createRace();
let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  const { race, events, state, delay } = buffer.sample(now);
  const shown = race ?? idle;
  if (shown.phase !== lastPhase) { lastPhase = shown.phase; overlays(shown); }
  renderer?.frame(shown, dt, events);
  audio.update(shown, events);
  renderHud($("#hud"), shown);
  showLink(state, delay);
  requestAnimationFrame(frame);
}
overlays(idle);
requestAnimationFrame(frame);
