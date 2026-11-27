// A remote screen: shows the host's race live, for friends who are far away.
import { connect, cleanCode } from "./net.js";
import { withRelayParam } from "./config.js";
import { fromSnapshot, eventsFromSnapshot, createRace } from "./sim/index.js";
import { createRenderer } from "./render/renderer.js";
import { bindToggle } from "./render/settings.js";
import { GameAudio, unlockOnFirstGesture } from "./render/audio.js";
import { $, renderQr, controllerLink, renderPlayers, renderHud, renderResults, setStatus, showFatal } from "./ui.js";

const room = cleanCode(new URLSearchParams(location.search).get("room"));
if (!room) location.replace("index.html");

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

// Two latest snapshots, so cars glide smoothly between updates.
let prev = null, cur = null, curAt = 0, gap = 1000 / 15;
let lastPhase = "";
let hostOnline = false;
let pendingEvents = []; // bumps, boosts, laps… from snapshots, played on the next frame

connect({
  room,
  role: "screen",
  onStatus: (s) => setStatus($("#status"), s),
  onMessage: (msg) => {
    if (msg.t === "welcome") setHost(msg.hasHost);
    else if (msg.t === "host") setHost(msg.online);
    else if (msg.t === "state") {
      const now = performance.now();
      if (cur) gap = Math.min(250, Math.max(30, now - curAt));
      prev = cur;
      cur = fromSnapshot(msg);
      curAt = now;
      pendingEvents.push(...eventsFromSnapshot(msg));
      setHost(true);
      if (cur.phase !== lastPhase) { lastPhase = cur.phase; overlays(cur); }
      renderPlayers($("#players"), cur);
    }
  },
});

function setHost(online) {
  hostOnline = online;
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

function blended() {
  if (!cur) return createRace();
  if (!prev) return cur;
  const t = Math.min(1, (performance.now() - curAt) / gap);
  const out = fromSnapshotClone(cur);
  for (const [pid, c] of out.cars) {
    const p = prev.cars.get(pid);
    if (!p) continue;
    c.x = p.x + (c.x - p.x) * t;
    c.y = p.y + (c.y - p.y) * t;
    let da = c.a - p.a;
    while (da > Math.PI) da -= Math.PI * 2;
    while (da < -Math.PI) da += Math.PI * 2;
    c.a = p.a + da * t;
  }
  return out;
}

function fromSnapshotClone(race) {
  const copy = { ...race, cars: new Map() };
  for (const [pid, c] of race.cars) copy.cars.set(pid, { ...c });
  return copy;
}

let lastFrame = performance.now();
function frame(now) {
  const dt = Math.min(0.1, (now - lastFrame) / 1000);
  lastFrame = now;
  const race = blended();
  renderer?.frame(race, dt, pendingEvents);
  audio.update(race, pendingEvents);
  pendingEvents = [];
  renderHud($("#hud"), race);
  requestAnimationFrame(frame);
}
overlays(createRace());
requestAnimationFrame(frame);
void hostOnline;
