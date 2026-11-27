// The phone controller: tilt to steer, tap BOOST. Sends input to the host about 15 times a second.
import { connect, cleanCode, isRoomCode } from "./net.js";
import { COLORS, LAPS } from "./sim/constants.js";
import { wheelAngle, wrapDeg, circularMeanDeg, spreadDeg, shapeSteering, DEFAULT_SHAPING } from "./controller/steering.js";
import { loadPadSettings, savePadSettings } from "./controller/pad-settings.js";
import { feel, canVibrate } from "./controller/haptics.js";
import { createPicker } from "./controller/picker.js";
import { ITEM_INFO } from "./controller/item-icons.js";
import { InputSender } from "./controller/input-sender.js";
import { t, lang, applyI18n, bindLanguageSelect, onLangChange } from "./i18n.js";
import { connectionLevel } from "./controller/connection.js";
import { Pinger } from "./pinger.js";
import { registerServiceWorker, lockLandscapeIfInstalled } from "./controller/install.js";
import { startAnalytics } from "./analytics.js";

registerServiceWorker();
startAnalytics();

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
let room = cleanCode(params.get("room"));

applyI18n();
bindLanguageSelect($("#lang"));
bindLanguageSelect($("#lang-settings"));

// ---------- Setup screen ----------
if (room) $("#setup-code").textContent = room;
else { $("#setup-code").textContent = ""; $("#code-label").classList.remove("hidden"); }

const store = {
  get(k) { try { return localStorage.getItem(k); } catch { return null; } },
  set(k, v) { try { localStorage.setItem(k, v); } catch {} },
};
$("#name").value = store.get("ca-name") || "";

// A player id that survives reloads, so a dropped phone gets its car back.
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

  await askMotionPermission();
  start(name);
});

// iPhones (and newer Chrome) only allow motion sensors after the person taps something and says yes.
async function askMotionPermission() {
  const DOE = window.DeviceOrientationEvent;
  if (DOE && typeof DOE.requestPermission === "function") {
    try {
      const res = await DOE.requestPermission();
      if (res !== "granted") useTouchSteering(t("motionOff"));
    } catch {
      useTouchSteering(t("motionFailed"));
    }
  }
}

// ---------- Steering ----------
let tilt = 0; // -1..1 from the motion sensors
let touch = 0; // -1..1 from the arrow buttons
let gotOrientation = false;
let forcedButtons = false; // true when this phone can't (or won't) share its motion sensors
let forcedByTimeout = false; // forced only because no readings came in time (the sensor may be slow)
let pad = loadPadSettings();
let shaping = { ...DEFAULT_SHAPING, sensitivity: pad.sensitivity, invert: pad.invert };
let lastOrientationAt = 0;
const buttonsMode = () => forcedButtons || pad.mode === "buttons";

// The wheel angle that counts as "straight ahead", so people can hold the phone however they like.
// Saved on this device; re-measured after joining and whenever they tap Re-center.
let center = Number(store.get("ca-center")) || 0;
let calibrating = null; // { samples: [] } while measuring
const CALIBRATE_MS = 1500;

function onOrientation(e) {
  if (e.beta == null || e.gamma == null) return;
  gotOrientation = true;
  if (forcedByTimeout) {
    // A slow sensor woke up after all: go back to tilting.
    forcedButtons = forcedByTimeout = false;
    applyMode();
    calibrate();
  }
  const now = performance.now();
  const dt = lastOrientationAt ? Math.min(0.1, (now - lastOrientationAt) / 1000) : 1 / 60;
  lastOrientationAt = now;
  const w = wheelAngle(e.beta, e.gamma, screenAngle());
  if (w.flat < 0.25) { tilt = 0; return; } // lying flat on a table: no steering
  if (calibrating) calibrating.samples.push(w.deg);
  tilt = shapeSteering(wrapDeg(w.deg - center), tilt, dt, shaping);
  pushInput();
}

// Shows "Hold your phone like a wheel" for 1.5 seconds and takes the average angle as center.
function calibrate() {
  if (buttonsMode()) return;
  calibrating = { samples: [] };
  const el = $("#calibrate");
  el.classList.remove("hidden");
  el.classList.remove("run");
  void el.offsetWidth; // restart the progress bar animation
  el.classList.add("run");
  setTimeout(() => {
    const { samples } = calibrating;
    calibrating = null;
    el.classList.add("hidden");
    const mean = circularMeanDeg(samples);
    // Ignore it if there was no sensor data, or the phone was waved around while measuring.
    if (samples.length >= 5 && spreadDeg(samples, mean) < 25) {
      center = mean;
      store.set("ca-center", center.toFixed(1));
    }
  }, CALIBRATE_MS);
}
$("#recenter").addEventListener("click", calibrate);

function screenAngle() {
  if (screen.orientation && typeof screen.orientation.angle === "number") return screen.orientation.angle;
  if (typeof window.orientation === "number") return window.orientation;
  return 0;
}

function useTouchSteering(why) {
  forcedButtons = true;
  applyMode();
  if (why) $("#sub").textContent = why;
}

// Shows the arrow buttons in buttons mode, and the Re-center button in tilt mode.
function applyMode() {
  const buttons = buttonsMode();
  $("#touch-steer").classList.toggle("hidden", !buttons);
  $("#recenter").classList.toggle("hidden", buttons);
  document.body.classList.toggle("buttons-mode", buttons);
  document.body.classList.toggle("left-handed", buttons && pad.leftHanded);
}

// ---------- Settings sheet ----------
const sheet = $("#settings");
function paintSettings() {
  for (const r of document.querySelectorAll('input[name="mode"]')) {
    r.checked = r.value === (buttonsMode() ? "buttons" : "tilt");
    if (r.value === "tilt") r.disabled = forcedButtons;
  }
  $("#no-tilt").classList.toggle("hidden", !forcedButtons);
  $("#sensitivity").value = String(pad.sensitivity);
  $("#sensitivity-value").textContent = `${pad.sensitivity.toFixed(1)}×`;
  $("#invert").checked = pad.invert;
  $("#vibration").checked = pad.vibration;
  $("#vibration-label").textContent = canVibrate() ? t("vibration") : t("flashInstead");
  $("#left-handed").checked = pad.leftHanded;
  $("#tilt-options").classList.toggle("hidden", buttonsMode());
  $("#button-options").classList.toggle("hidden", !buttonsMode());
}
function changeSettings(patch) {
  const wasButtons = buttonsMode();
  pad = { ...pad, ...patch };
  savePadSettings(pad);
  shaping = { ...DEFAULT_SHAPING, sensitivity: pad.sensitivity, invert: pad.invert };
  applyMode();
  paintSettings();
  if (wasButtons && !buttonsMode()) calibrate(); // switching to tilt: measure straight ahead first
}
$("#open-settings").addEventListener("click", () => { paintSettings(); sheet.showModal(); });
$("#close-settings").addEventListener("click", () => sheet.close());
for (const r of document.querySelectorAll('input[name="mode"]')) {
  r.addEventListener("change", () => changeSettings({ mode: r.value }));
}
$("#sensitivity").addEventListener("input", (e) => changeSettings({ sensitivity: Number(e.target.value) }));
$("#invert").addEventListener("change", (e) => changeSettings({ invert: e.target.checked }));
$("#vibration").addEventListener("change", (e) => changeSettings({ vibration: e.target.checked }));
$("#left-handed").addEventListener("change", (e) => changeSettings({ leftHanded: e.target.checked }));
$("#settings-recenter").addEventListener("click", () => { sheet.close(); calibrate(); });

const hold = (el, value) => {
  const on = (e) => { e.preventDefault(); touch = value; el.classList.add("pressed"); pushInput(); };
  const off = (e) => { e.preventDefault(); if (touch === value) touch = 0; el.classList.remove("pressed"); pushInput(); };
  el.addEventListener("pointerdown", on);
  el.addEventListener("pointerup", off);
  el.addEventListener("pointercancel", off);
  el.addEventListener("pointerleave", off);
};
hold($("#left"), -1);
hold($("#right"), 1);

// ---------- Sending input ----------
// Steering goes out as soon as it changes (see InputSender for the limits that keep it cheap).
const sender = new InputSender((m) => net?.send(m) ?? false);
const steerValue = () => Math.round((buttonsMode() ? touch : tilt) * 100);
let boostHeld = false;
// Steering only matters from the countdown to the finish; outside that, sending it would just
// spend the relay's free budget.
const inputLive = () => phase === "countdown" || phase === "racing";
function pushInput(boost = false) {
  if (inputLive()) sender.update(steerValue(), performance.now(), boost, boostHeld);
}

// ---------- Boost ----------
// Tap = boost (when it's recharged). Hold while steering hard = drift; let go for a mini-boost.
// The host decides which, so we always send the press and whether it's still held.
let cooling = 0;
$("#boost").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  $("#boost").setPointerCapture?.(e.pointerId); // so letting go anywhere still counts as letting go
  boostHeld = true;
  pushInput(true);
  $("#boost").classList.add("pressed");
});
const unpress = () => {
  if (boostHeld) { boostHeld = false; pushInput(); }
  $("#boost").classList.remove("pressed");
};
$("#boost").addEventListener("pointerup", unpress);
$("#boost").addEventListener("pointercancel", unpress);
$("#boost").addEventListener("lostpointercapture", unpress);

$("#start-race").addEventListener("click", () => net?.send({ t: "start" }));
$("#use").addEventListener("pointerdown", (e) => { e.preventDefault(); net?.send({ t: "use" }); });

// Shows the held item on the USE button (or hides it when your hands are empty).
let shownItem = null;
function showItem(item) {
  if (item === shownItem) return;
  shownItem = item;
  const info = item && ITEM_INFO[item];
  $("#use").classList.toggle("hidden", !info);
  if (!info) return;
  $("#use .icon").innerHTML = info.svg;
  $("#use .label").textContent = t("useItem", { item: t(`item_${item}`) });
  $("#use").setAttribute("aria-label", t("useItemLabel", { item: t(`item_${item}`) }));
}

// Lobby: pick a car and colour, then READY. The host checks every pick.
const picker = createPicker($("#picker"), {
  onPick: (choice) => net?.send({ t: "pick", ...choice }),
  onReady: (on) => net?.send({ t: "ready", on }),
  onVote: (id) => net?.send({ t: "vote", id }),
});

// ---------- Live ----------
let net = null;
let phase = "lobby";

function start(name) {
  $("#setup").classList.add("hidden");
  $("#live").classList.remove("hidden");
  $("#me").textContent = name;
  history.replaceState(null, "", `${location.pathname}?${new URLSearchParams({ ...Object.fromEntries(params), room })}`);

  addEventListener("deviceorientation", onOrientation);
  lockLandscapeIfInstalled();
  calibrate();
  applyMode();
  setTimeout(() => {
    if (gotOrientation || forcedButtons) return;
    useTouchSteering(t("noTilt"));
    forcedByTimeout = true;
  }, 1500);

  keepAwake();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") keepAwake(); });

  net = connect({
    room, role: "controller", name, pid,
    onStatus: (s, code, reason) => {
      if (s === "open") { $("#info").textContent = t("connected"); pinger.start(); }
      else if (s === "connecting") $("#info").textContent = t("connecting");
      else $("#info").textContent = t({ 4002: "roomFull", 4003: "roomClosedShort", 4004: "refreshShort" }[code] ?? "reconnecting");
    },
    onMessage: onHostMessage,
  });

  // Sends anything the rate limit held back, and the heartbeat.
  setInterval(() => { if (inputLive()) sender.tick(performance.now()); }, 25);

  // The on-screen wheel follows the steering every frame.
  const wheel = $("#wheel");
  const drawWheel = () => {
    wheel.style.transform = `rotate(${steerValue() * 0.9}deg)`;
    requestAnimationFrame(drawWheel);
  };
  drawWheel();
}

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

function onHostMessage(msg) {
  if (msg.t === "welcome") {
    if (!msg.hasHost) showMsg(t("waitingBigScreen"), t("waitingBigScreenSub"));
  } else if (msg.t === "host") {
    if (!msg.online) showMsg(t("bigScreenGone"), t("bigScreenGoneSub"));
  } else if (msg.t === "error") {
    const title = t({ old: "pleaseRefresh", closed: "roomClosed", full: "cantJoin" }[msg.code] ?? "cantJoin");
    showMsg(title, msg.reason);
  } else if (msg.t === "pong") {
    pinger.pong(msg.id);
  } else if (msg.t === "buzz") {
    feel(msg.k, { enabled: pad.vibration, flashEl: $("#flash") });
  } else if (msg.t === "you") {
    document.documentElement.style.setProperty("--car", COLORS[msg.color % COLORS.length]);
    phase = msg.ph;
    cooling = msg.cool || 0;
    showItem(phase === "racing" && !msg.fin ? msg.item : null);
    $("#boost").classList.toggle("cooling", cooling > 0);
    $("#boost").textContent = cooling > 0 ? `${cooling}` : "BOOST";
    // Phones restart from the results screen; in the lobby they use READY instead.
    $("#start-race").classList.toggle("hidden", phase !== "results");
    $("#live").classList.toggle("in-lobby", phase === "lobby");
    $("#picker").classList.toggle("hidden", phase !== "lobby");
    if (phase === "lobby") {
      picker.update({
        color: msg.color, model: msg.model ?? 0, ready: !!msg.ready, taken: msg.taken || [],
        track: msg.tr, vote: msg.vote, counts: msg.tv || {},
      });
      if (msg.as) showMsg(t("startingIn", { n: msg.as }), t("everyoneReady"));
      else if (msg.ready) showMsg(t("youreReady"), t("waitingOthersCount", { ready: msg.rc, total: msg.pc }));
      else showMsg(t("pickCar"), t("pickCarSub"));
    }
    else if (phase === "countdown") showMsg(msg.cd > 0 ? String(Math.min(3, msg.cd)) : "GO!", t("getReady"));
    else if (phase === "racing") {
      showMsg(
        msg.fin ? t("finished") : t("placeOf", { place: ordinal(msg.place), total: msg.of }),
        msg.fin ? t("waitingOthers") : t("lapOf", { lap: Math.max(1, Math.min(LAPS, msg.lap)), laps: LAPS }),
      );
    }
    else if (phase === "results") showMsg(t("placeFinal", { place: ordinal(msg.place) }), t("niceRace"));
    lastYou = msg;
  }
}

// Switching language redraws the words the code wrote itself.
let lastYou = null;
onLangChange(() => {
  if (lastYou) onHostMessage(lastYou);
  picker.relabel();
  paintSettings();
  const item = shownItem;
  shownItem = undefined;
  showItem(item);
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
