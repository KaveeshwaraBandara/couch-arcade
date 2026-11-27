// A remote screen: shows the host's game live, for friends who are far away. The platform part
// (connection, smooth playback, lobby and results overlays) is the same for every game; the
// game's own screen view (web/js/games/<id>/) decodes its snapshots and draws them.
import { connect, cleanCode, isRoomCode } from "./net.js";
import { withRelayParam } from "./config.js";
import { gameById } from "./games/index.js";
import { SnapshotBuffer } from "./snapshot-buffer.js";
import { Pinger } from "./pinger.js";
import { registerSiteWorker } from "./site-worker.js";
import { startAnalytics } from "./analytics.js";
import { bindToggle, settings } from "./render/settings.js";
import { Music } from "./render/music.js";
import { createQuality } from "./render/quality.js";
import { Captions } from "./render/captions.js";
import { DEBUG } from "./render/debug.js";
import { $, renderQr, controllerLink, renderPlayers, setStatus, showFatal, showProblem, hideProblem, watchConnection } from "./ui.js";

window.__caStarted = true; // the page's script runs: no "old browser" message (see the HTML)

registerSiteWorker();
startAnalytics();

const room = cleanCode(new URLSearchParams(location.search).get("room"));
if (!isRoomCode(room)) location.replace("index.html");

const joinUrl = withRelayParam(controllerLink(room).toString());
$("#room-code").textContent = room;
$("#corner-code").textContent = room;
$("#join-url").textContent = joinUrl.replace(/^https?:\/\//, "");
renderQr($("#qr"), joinUrl);
renderQr($("#qr-mini"), joinUrl);

// ---------- The game being shown (it changes when the host picks another one) ----------
let game = null;
let view = null;
let buffer = null; // plays the game ~100 ms in the past, smoothly (see snapshot-buffer.js)
let latest = null; // the newest state, for the lobby's player list
let lastPhase = "";

function showGame(id) {
  view?.destroy();
  game = gameById(id);
  const old = $("#game");
  const canvas = document.createElement("canvas");
  canvas.id = "game";
  canvas.setAttribute("aria-label", `${game.meta.name}, the game`);
  old.replaceWith(canvas);
  view = game.createScreen({ canvas });
  document.body.dataset.game = game.meta.id; // game-specific styles (the HUD's place and size)
  view.ready.catch((err) => showFatal("This browser couldn't start the game graphics (WebGL). Try Chrome, Edge, Firefox or Safari.", err));
  view.audio.setEnabled(settings.sound);
  view.setLowGraphics(quality.low);
  buffer = new SnapshotBuffer({ blend: view.blend });
  latest = null;
  lastPhase = "";
  $("#results-eyebrow").textContent = view.labels.eyebrow;
}

bindToggle($("#shake-toggle"), "shake", (on) => `Screen shake: ${on ? "on" : "off"}`);
// Switches to low graphics by itself if frames are slow (see render/quality.js).
const quality = createQuality($("#graphics-toggle"), (low) => view?.setLowGraphics(low));
if (DEBUG) window.__couch = { get quality() { return quality.label(); } };
// Words for the sound cues, for anyone who can't hear them (off until switched on).
const captions = new Captions($("#captions"));
bindToggle($("#captions-toggle"), "captions", (on) => `Captions: ${on ? "on" : "off"}`, (on) => { if (!on) captions.clear(); });
const music = new Music();
music.setEnabled(settings.music);
bindToggle($("#music-toggle"), "music", (on) => `Music: ${on ? "on" : "off"}`, (on) => music.setEnabled(on));
for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => music.unlock(), { passive: true });
bindToggle($("#sound-toggle"), "sound", (on) => `Sound: ${on ? "on" : "off"}`, (on) => view?.audio.setEnabled(on));
// Browsers only allow sound after a click or key press.
for (const type of ["pointerdown", "keydown"]) addEventListener(type, () => view?.audio.unlock(), { passive: true });

// Why the relay turned this screen away, in plain words.
const ERRORS = {
  closed: "This room has closed because its host left. Ask them for a new invite link.",
  full: "This room already has as many far-away screens as it can take. Try again in a little while.",
  old: "This page is out of date. Please refresh it to keep watching.",
};

// The relay can't be reached (no internet, or it's down): say so, and that it keeps trying.
const relayWatch = watchConnection(
  () => showProblem("Can't reach the game server. Check this computer's internet connection; it keeps trying by itself."),
  hideProblem,
);

let hostOnline = true; // as far as we know (the relay tells us when it changes)
let pingMs = null;
const pinger = new Pinger((m) => conn.send(m), (rtt) => { pingMs = rtt; shownLink = ""; });
const conn = connect({
  room,
  role: "screen",
  onStatus: (s) => { setStatus($("#status"), s); if (s === "open") pinger.start(); relayWatch(s); },
  onMessage: (msg) => {
    if (msg.t === "pong") pinger.pong(msg.id);
    else if (msg.t === "error") showFatal(ERRORS[msg.code] ?? msg.reason);
    else if (msg.t === "welcome") setHost(msg.hasHost);
    else if (msg.t === "host") setHost(msg.online);
    else if (msg.t === "state") {
      if (!view || game.meta.id !== gameById(msg.g).meta.id) showGame(msg.g);
      const state = view.decode(msg);
      if (!state) return; // a delta from before our first full snapshot: wait for the next one
      latest = state;
      buffer.push(state, msg.ts, performance.now(), view.events(msg));
      setHost(true);
      renderPlayers($("#players"), view.players(state));
    }
  },
});

function setHost(online) {
  $("#waiting").textContent = online
    ? "Waiting for the host to start the game."
    : "The host's computer isn't connected yet. Check the room code, or wait for them to open the game.";
  // Mid-game, the lobby (where that text is) isn't showing: put it on top of the game instead.
  if (online === hostOnline) return;
  hostOnline = online;
  if (!online && lastPhase && lastPhase !== "lobby") showProblem("The host's screen dropped out. The game picks up again when it's back.");
  else if (online) hideProblem();
}

function overlays(phase, state) {
  $("#lobby").classList.toggle("hidden", phase !== "lobby");
  $("#corner").classList.toggle("hidden", phase === "lobby");
  $("#results").classList.toggle("hidden", phase !== "results");
  if (phase === "results" && state) view.renderResults($("#game-results"), state);
}

// The little "live" readout: how far behind the host this screen plays, and whether it's smooth.
let shownLink = "";
function showLink(state, delay) {
  const level = state === "live" ? (delay < 160 ? "good" : "ok") : state === "late" ? "ok" : "bad";
  const ping = pingMs === null ? "" : ` · ping ${Math.round(pingMs)} ms`;
  const text = state === "waiting" ? "Waiting for the game…" : state === "stalled" ? "Connection paused…" : `Live · ${Math.round(delay / 10) * 10} ms behind${ping}`;
  const key = `${level}|${text}`;
  if (key === shownLink) return;
  shownLink = key;
  $("#link").className = `link-pill ${level}`;
  $("#link").textContent = text;
}

let lastFrame = performance.now();
function frame(now) {
  const gap = (now - lastFrame) / 1000; // real seconds since the last frame
  const dt = Math.min(0.1, gap);
  lastFrame = now;
  quality.tick(gap);
  if (view) {
    const { race: state, events, state: link, delay } = buffer.sample(now);
    const phase = state ? view.phase(state) : "lobby";
    if (phase !== lastPhase) { lastPhase = phase; overlays(phase, state); }
    if (state) {
      view.frame(state, dt, events);
      music.setMood(phase === "lobby" || phase === "results" ? "lounge" : "drive", 0);
      if (settings.captions) for (const text of view.audio.cues(state, events)) captions.show(text);
      view.renderHud($("#hud"), state);
    }
    showLink(link, delay);
    captions.update();
  } else {
    showLink("waiting", 0);
  }
  requestAnimationFrame(frame);
}
overlays("lobby", null);
requestAnimationFrame(frame);
