// The phone controller. This file is the platform part, the same for every game: joining a room,
// the connection and its ping dot, haptics, settings, language, and the lobby (pick, vote, READY).
// The in-game controls come from a layout chosen by the game's controllerConfig():
//   "wheel"  tilt to steer, BOOST, USE (controller/wheel.js)
//   "bowl"   aim, then hold, swing and let go (controller/bowl.js)
//   "arena"  a stick to drive, DASH and BRACE (controller/arena.js)
//   "putt"   aim on a map of the hole, then pull back, swing or time a meter (controller/putt.js)
//   "draw"   draw on a sheet of paper, or type guesses (controller/draw.js)
import { connect, cleanCode, isRoomCode } from "./net.js";
import { COLORS, playerNumber } from "./sim/constants.js";
import { catalogById } from "./games/catalog.js";
import { loadPadSettings, savePadSettings } from "./controller/pad-settings.js";
import { feel, canVibrate } from "./controller/haptics.js";
import { createPicker } from "./controller/picker.js";
import { askMotionPermission } from "./controller/motion.js";
import { createWheelLayout } from "./controller/wheel.js";
import { createBowlLayout } from "./controller/bowl.js";
import { createArenaLayout } from "./controller/arena.js";
import { createPuttLayout } from "./controller/putt.js";
import { createDrawLayout } from "./controller/draw.js";
import { t, lang, applyI18n, bindLanguageSelect, onLangChange } from "./i18n.js";
import { connectionLevel } from "./controller/connection.js";
import { Pinger } from "./pinger.js";
import { registerServiceWorker, lockLandscapeIfInstalled } from "./controller/install.js";
import { startAnalytics } from "./analytics.js";

window.__caStarted = true; // the page's script runs: no "old browser" message (see the HTML)

registerServiceWorker();
startAnalytics();

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
let room = cleanCode(params.get("room"));

applyI18n();
bindLanguageSelect($("#lang"));
bindLanguageSelect($("#lang-settings"));

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};

// ---------- Setup screen ----------
if (room) $("#setup-code").textContent = room;
else { $("#setup-code").textContent = ""; $("#code-label").classList.remove("hidden"); }
$("#name").value = store.get("ca-name") || "";

// A player id that survives reloads, so a dropped phone gets its place back.
let pid = store.get("ca-pid");
if (!pid) { pid = Math.random().toString(36).slice(2, 10); store.set("ca-pid", pid); }

$("#setup").addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!room) room = cleanCode($("#code").value);
  if (!isRoomCode(room)) {
    $("#setup-error").textContent = t("codeInvalid");
    if (!isRoomCode(cleanCode(params.get("room")))) { room = ""; $("#code-label").classList.remove("hidden"); }
    return;
  }
  const name = ($("#name").value.trim() || "Player").slice(0, 12);
  store.set("ca-name", name);
  const style = document.querySelector('input[name="style"]:checked')?.value;
  if (style) changeSettings({ autoGas: style === "easy" });
  goFullscreen();
  // iPhones (and newer Chrome) only share motion sensors after a tap and a yes.
  const permission = await askMotionPermission();
  if (permission === "denied") useButtons(t("motionOff"));
  start(name);
});

// ---------- Motion sensors or buttons ----------
let gotOrientation = false;
let forcedButtons = false; // true when this phone can't (or won't) share its motion sensors
let forcedByTimeout = false; // forced only because no readings came in time (the sensor may be slow)
let pad = loadPadSettings();
// How this phone steers: what the player chose, unless it has no tilt sensor (then a touch stick,
// or the ◀ ▶ buttons if they picked those).
const steerMode = () => (forcedButtons && pad.mode === "tilt" ? "stick" : pad.mode);
const buttonsMode = () => steerMode() !== "tilt";
// How this phone bowls: swinging needs the motion sensors, so without them it's a flick.
const bowlMode = () => (forcedButtons && pad.bowlMode === "swing" ? "flick" : pad.bowlMode);
// How this phone drives a saucer: tilting needs the motion sensors, so without them it's the stick.
const arenaMode = () => (forcedButtons && pad.arenaMode === "tilt" ? "stick" : pad.arenaMode);
// How this phone putts: swinging needs the motion sensors, so without them it's pulling back.
const puttMode = () => (forcedButtons && pad.puttMode === "swing" ? "pull" : pad.puttMode);

function useButtons(why) {
  forcedButtons = true;
  applyMode();
  if (why) $("#sub").textContent = why;
}

// Shows the Re-center button when tilting; the layout arranges its own controls.
function applyMode() {
  const buttons = buttonsMode();
  $("#recenter").classList.toggle("hidden", buttons || layout?.name !== "wheel");
  $("#cam").classList.toggle("hidden", layout?.name !== "wheel");
  document.body.classList.toggle("buttons-mode", buttons);
  layout?.settingsChanged?.(pad, false);
}

// Android: going full screen hides the browser bars and lets the page stay sideways. (iPhones
// don't allow this for web pages; "Add to Home Screen" does the same there.)
function goFullscreen() {
  const el = document.documentElement;
  if (document.fullscreenElement || !el.requestFullscreen || !matchMedia("(pointer: coarse)").matches) return;
  el.requestFullscreen({ navigationUI: "hide" }).then(() => screen.orientation?.lock?.("landscape")).catch(() => {});
}

function onOrientation(e) {
  if (e.beta == null || e.gamma == null) return;
  gotOrientation = true;
  if (forcedByTimeout) {
    // A slow sensor woke up after all: go back to motion controls.
    forcedButtons = forcedByTimeout = false;
    applyMode();
    layout?.calibrate?.();
  }
  layout?.onOrientation?.(e);
}

// ---------- Layouts ----------
const env = {
  $, t, store,
  send: (m) => net?.send(m) ?? false,
  pad: () => pad,
  buttonsMode,
  steerMode,
  bowlMode,
  arenaMode,
  puttMode,
  showMsg,
  ordinal,
  feel: (kind) => feel(kind, { enabled: pad.vibration, flashEl: $("#flash") }),
  // A short tick you can feel (Android only; there's no flash for these).
  vibrate: (ms) => { if (pad.vibration && canVibrate()) try { navigator.vibrate(ms); } catch {} },
};
const layouts = { wheel: createWheelLayout(env), bowl: createBowlLayout(env), arena: createArenaLayout(env), putt: createPuttLayout(env), draw: createDrawLayout(env) };
let layout = null;
let config = null;

// Switches the controls to the ones the game asks for (when the host picks another game, too).
function useGame(gameId) {
  const next = catalogById(gameId).controllerConfig();
  if (config && next.layout === config.layout && JSON.stringify(next.picker) === JSON.stringify(config.picker)) return;
  config = next;
  layout?.leave();
  layout = layouts[config.layout];
  document.body.dataset.layout = config.layout;
  picker.configure(config.picker);
  applyMode();
  paintSettings();
  layout.enter();
}

// ---------- Settings sheet ----------
const sheet = $("#settings");
// The three ways to play share the radio buttons: tilt / touch stick / buttons for racing,
// swing / flick / buttons for bowling, stick / tilt / buttons for Saucer Sumo, and swing / pull
// back / power meter for mini golf (each remembered on its own).
const BOWL_RADIO = { swing: "tilt", flick: "stick", buttons: "buttons" };
const RADIO_BOWL = { tilt: "swing", stick: "flick", buttons: "buttons" };
const PUTT_RADIO = { swing: "tilt", pull: "stick", meter: "buttons" };
const RADIO_PUTT = { tilt: "swing", stick: "pull", buttons: "meter" };
const NO_MOTION = { wheel: "noTiltSettings", bowl: "noMotionBowl", arena: "noTiltArena", putt: "noMotionPutt" };
const MODE_LABELS = { bowl: ["swing", "flick", "buttons"], putt: ["swingPutt", "pullBack", "powerMeter"] };
function paintSettings() {
  const kind = layout?.name ?? "wheel";
  const wheel = kind === "wheel";
  $("#steer-legend").textContent = t(layout?.settingsLegend ?? "steerWith");
  const [motion, touch, buttons] = MODE_LABELS[kind] ?? ["tilt", "stick", "buttons"];
  $("#mode-motion-label").textContent = t(motion);
  $("#mode-touch-label").textContent = t(touch);
  $("#mode-buttons-label").textContent = t(buttons);
  const chosen = kind === "bowl" ? BOWL_RADIO[bowlMode()] : kind === "putt" ? PUTT_RADIO[puttMode()] : kind === "arena" ? arenaMode() : steerMode();
  for (const r of document.querySelectorAll('input[name="mode"]')) {
    r.checked = r.value === chosen;
    if (r.value === "tilt") r.disabled = forcedButtons;
  }
  for (const el of document.querySelectorAll(".race-only")) el.classList.toggle("hidden", !wheel);
  // Some layouts have only one way to play (drawing): no choice to offer.
  $("#steer-legend").closest("fieldset").classList.toggle("hidden", layout?.modes === false);
  $("#auto-gas").checked = pad.autoGas;
  $("#no-tilt").classList.toggle("hidden", !forcedButtons || layout?.modes === false);
  $("#no-tilt").textContent = t(NO_MOTION[kind] ?? NO_MOTION.wheel);
  $("#sensitivity").value = String(pad.sensitivity);
  $("#sensitivity-value").textContent = `${pad.sensitivity.toFixed(1)}×`;
  $("#invert").checked = pad.invert;
  $("#vibration").checked = pad.vibration;
  $("#vibration-label").textContent = canVibrate() ? t("vibration") : t("flashInstead");
  $("#left-handed").checked = pad.leftHanded;
  // Sensitivity and invert are for tilting and the touch stick; re-center only for tilting.
  $("#tilt-options").classList.toggle("hidden", !wheel || steerMode() === "buttons");
  $("#settings-recenter").classList.toggle("hidden", kind === "arena" ? arenaMode() !== "tilt" : !wheel || steerMode() !== "tilt");
  $("#button-options").classList.toggle("hidden", kind === "bowl");
}
function changeSettings(patch) {
  const wasButtons = buttonsMode();
  pad = { ...pad, ...patch };
  savePadSettings(pad);
  applyMode();
  paintSettings();
  layout?.settingsChanged?.(pad, wasButtons && !buttonsMode());
}
$("#open-settings").addEventListener("click", () => { paintSettings(); sheet.showModal(); });
$("#close-settings").addEventListener("click", () => sheet.close());
for (const r of document.querySelectorAll('input[name="mode"]')) {
  r.addEventListener("change", () => {
    const kind = layout?.name;
    changeSettings(kind === "bowl" ? { bowlMode: RADIO_BOWL[r.value] } : kind === "putt" ? { puttMode: RADIO_PUTT[r.value] } : kind === "arena" ? { arenaMode: r.value } : { mode: r.value });
  });
}
$("#sensitivity").addEventListener("input", (e) => changeSettings({ sensitivity: Number(e.target.value) }));
$("#invert").addEventListener("change", (e) => changeSettings({ invert: e.target.checked }));
$("#vibration").addEventListener("change", (e) => changeSettings({ vibration: e.target.checked }));
$("#left-handed").addEventListener("change", (e) => changeSettings({ leftHanded: e.target.checked }));
$("#auto-gas").addEventListener("change", (e) => changeSettings({ autoGas: e.target.checked }));
// The setup screen remembers the last control style.
for (const r of document.querySelectorAll('input[name="style"]')) r.checked = r.value === (pad.autoGas ? "easy" : "pro");

$("#start-race").addEventListener("click", () => net?.send({ t: "start" }));

// Lobby: pick what the game offers (track, car, colour), then READY. The host checks every pick.
const picker = createPicker($("#picker"), {
  onPick: (choice) => net?.send({ t: "pick", ...choice }),
  onReady: (on) => net?.send({ t: "ready", on }),
  onVote: (id) => net?.send({ t: "vote", id }),
});

// ---------- Live ----------
let net = null;

function start(name) {
  $("#setup").classList.add("hidden");
  $("#live").classList.remove("hidden");
  $("#me").textContent = name;
  history.replaceState(null, "", `${location.pathname}?${new URLSearchParams({ ...Object.fromEntries(params), room })}`);

  useGame(null); // until the host says which game it is
  addEventListener("deviceorientation", onOrientation);
  addEventListener("devicemotion", (e) => layout?.onMotion?.(e));
  lockLandscapeIfInstalled();
  setTimeout(() => {
    if (gotOrientation || forcedButtons) return;
    useButtons(t("noTilt"));
    forcedByTimeout = true;
  }, 1500);

  keepAwake();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") keepAwake(); });

  net = connect({
    room, role: "controller", name, pid,
    onStatus: (s, code) => {
      relayWatch(s);
      if (s === "open") { $("#info").textContent = t("connected"); pinger.start(); }
      else if (s === "connecting") $("#info").textContent = t("connecting");
      else $("#info").textContent = t({ 4002: "roomFull", 4003: "roomClosedShort", 4004: "refreshShort" }[code] ?? "reconnecting");
    },
    onMessage: onHostMessage,
  });
}

// The relay can't be reached for a while (no signal, or it's down): say so. It keeps trying, and
// the next word from the big screen replaces this message.
let wasDown = false;
const relayWatch = (state) => {
  clearTimeout(relayWatch.timer);
  if (state === "open") {
    if (wasDown) { wasDown = false; showMsg(t("connected"), ""); }
    return;
  }
  relayWatch.timer = setTimeout(() => { wasDown = true; showMsg(t("cantReachServer"), t("cantReachServerSub")); }, 6000);
};

// ---------- Connection quality ----------
// Every 2 seconds the phone pings the host and times the answer: green under 150 ms,
// yellow under 400 ms, red if slower or if answers stop coming.
const pinger = new Pinger((m) => net?.send(m) ?? false, (rtt) => setConnection(rtt));
function setConnection(rtt) {
  const level = connectionLevel(rtt);
  const el = $("#conn");
  el.className = `conn ${level}`;
  const text = rtt == null ? "Connection lost" : `Connection ${level === "good" ? "good" : level === "ok" ? "slow" : "poor"}, ${Math.round(rtt)} ms`;
  el.setAttribute("aria-label", text);
  el.title = text;
}

let lastYou = null;
function onHostMessage(msg) {
  if (msg.t === "welcome") {
    if (!msg.hasHost) showMsg(t("waitingBigScreen"), t("waitingBigScreenSub"));
  } else if (msg.t === "host") {
    if (!msg.online) showMsg(t("bigScreenGone"), t("bigScreenGoneSub"));
  } else if (msg.t === "error") {
    // Why the relay turned us away, in this phone's language (its own reason is English).
    const [title, sub] = { old: ["pleaseRefresh", "pleaseRefreshSub"], closed: ["roomClosed", "roomClosedSub"], full: ["cantJoin", "roomFullSub"] }[msg.code] ?? ["cantJoin"];
    showMsg(t(title), sub ? t(sub) : msg.reason);
  } else if (msg.t === "pong") {
    pinger.pong(msg.id);
  } else if (msg.t === "buzz") {
    feel(msg.k, { enabled: pad.vibration, flashEl: $("#flash") });
    layout?.onBuzz?.(msg.k);
  } else if (msg.t === "you") {
    lastYou = msg;
    useGame(msg.g);
    document.documentElement.style.setProperty("--car", COLORS[msg.color % COLORS.length]);
    $("#me-num").textContent = String(playerNumber(msg.color)); // same number as on your car
    // Phones restart from the results screen; in the lobby they use READY instead.
    $("#start-race").classList.toggle("hidden", msg.ph !== "results");
    $("#live").classList.toggle("in-lobby", msg.ph === "lobby");
    $("#picker").classList.toggle("hidden", msg.ph !== "lobby");
    if (msg.ph === "lobby") {
      picker.update({
        color: msg.color, model: msg.model ?? 0, ready: !!msg.ready, taken: msg.taken || [],
        track: msg.tr, vote: msg.vote, counts: msg.tv || {},
      });
      if (msg.as) showMsg(t("startingIn", { n: msg.as }), t("everyoneReady"));
      else if (msg.ready) showMsg(t("youreReady"), t("waitingOthersCount", { ready: msg.rc, total: msg.pc }));
      else if (config.picker.cars) showMsg(t("pickCar"), t("pickCarSub"));
      else showMsg(t("pickColour"), t("pickColourSub"));
    } else {
      layout.onYou(msg);
    }
  }
}

// Switching language redraws the words the code wrote itself.
onLangChange(() => {
  if (lastYou) onHostMessage(lastYou);
  picker.relabel();
  paintSettings();
  layout?.relabel();
});

function showMsg(big, sub) {
  $("#big").textContent = big;
  $("#sub").textContent = sub;
}

// 1st, 2nd, 3rd… in English; just the number elsewhere (the sentence around it says "place").
function ordinal(n) {
  if (lang() !== "en") return String(n);
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

let wakeLock = null;
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
  void wakeLock;
}
