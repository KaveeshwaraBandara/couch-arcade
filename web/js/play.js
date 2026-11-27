// The phone controller: tilt to steer, tap BOOST. Sends input to the host about 15 times a second.
import { connect, cleanCode } from "./net.js";
import { COLORS } from "./sim/constants.js";
import { wheelAngle, wrapDeg, circularMeanDeg, spreadDeg, shapeSteering, DEFAULT_SHAPING } from "./controller/steering.js";

const $ = (s) => document.querySelector(s);
const params = new URLSearchParams(location.search);
let room = cleanCode(params.get("room"));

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
  if (room.length < 4) { $("#setup-error").textContent = "Type the 4-letter code from the big screen."; return; }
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
      if (res !== "granted") useTouchSteering("Motion access is turned off, so use the arrow buttons. To tilt instead, allow motion sensors for this site (on iPhone: close Safari fully and try again).");
    } catch {
      useTouchSteering("This phone wouldn't share its motion sensors, so use the arrow buttons.");
    }
  }
}

// ---------- Steering ----------
let tilt = 0; // -1..1 from the motion sensors
let touch = 0; // -1..1 from the arrow buttons
let gotOrientation = false;
let touchMode = false;
let shaping = { ...DEFAULT_SHAPING };
let lastOrientationAt = 0;

// The wheel angle that counts as "straight ahead", so people can hold the phone however they like.
// Saved on this device; re-measured after joining and whenever they tap Re-center.
let center = Number(store.get("ca-center")) || 0;
let calibrating = null; // { samples: [] } while measuring
const CALIBRATE_MS = 1500;

function onOrientation(e) {
  if (e.beta == null || e.gamma == null) return;
  gotOrientation = true;
  const now = performance.now();
  const dt = lastOrientationAt ? Math.min(0.1, (now - lastOrientationAt) / 1000) : 1 / 60;
  lastOrientationAt = now;
  const w = wheelAngle(e.beta, e.gamma, screenAngle());
  if (w.flat < 0.25) { tilt = 0; return; } // lying flat on a table: no steering
  if (calibrating) calibrating.samples.push(w.deg);
  tilt = shapeSteering(wrapDeg(w.deg - center), tilt, dt, shaping);
}

// Shows "Hold your phone like a wheel" for 1.5 seconds and takes the average angle as center.
function calibrate() {
  if (touchMode) return;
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
  touchMode = true;
  $("#recenter").classList.add("hidden");
  $("#touch-steer").classList.remove("hidden");
  if (why) $("#sub").textContent = why;
}

const hold = (el, value) => {
  const on = (e) => { e.preventDefault(); touch = value; el.classList.add("pressed"); };
  const off = (e) => { e.preventDefault(); if (touch === value) touch = 0; el.classList.remove("pressed"); };
  el.addEventListener("pointerdown", on);
  el.addEventListener("pointerup", off);
  el.addEventListener("pointercancel", off);
  el.addEventListener("pointerleave", off);
};
hold($("#left"), -1);
hold($("#right"), 1);

// ---------- Boost ----------
let boostQueued = false;
let cooling = 0;
$("#boost").addEventListener("pointerdown", (e) => {
  e.preventDefault();
  if (cooling > 0) return;
  boostQueued = true;
  $("#boost").classList.add("pressed");
});
const unpress = () => $("#boost").classList.remove("pressed");
$("#boost").addEventListener("pointerup", unpress);
$("#boost").addEventListener("pointercancel", unpress);

$("#start-race").addEventListener("click", () => net?.send({ t: "start" }));

// ---------- Live ----------
let net = null;
let phase = "lobby";

function start(name) {
  $("#setup").classList.add("hidden");
  $("#live").classList.remove("hidden");
  $("#me").textContent = name;
  history.replaceState(null, "", `${location.pathname}?${new URLSearchParams({ ...Object.fromEntries(params), room })}`);

  addEventListener("deviceorientation", onOrientation);
  calibrate();
  setTimeout(() => { if (!gotOrientation && !touchMode) useTouchSteering("No tilt sensor found, so use the arrow buttons."); }, 1500);

  keepAwake();
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "visible") keepAwake(); });

  net = connect({
    room, role: "controller", name, pid,
    onStatus: (s, code, reason) => {
      if (s === "open") $("#info").textContent = "connected";
      else if (s === "connecting") $("#info").textContent = "connecting…";
      else $("#info").textContent = code === 4002 ? (reason || "room is full") : "reconnecting…";
    },
    onMessage: onHostMessage,
  });

  let lastSent = "", lastAt = 0;
  setInterval(() => {
    const steer = Math.round((touchMode && touch !== 0 ? touch : tilt + touch) * 100);
    const clamped = Math.max(-100, Math.min(100, steer));
    $("#wheel").style.transform = `rotate(${clamped * 0.9}deg)`;
    const b = boostQueued;
    boostQueued = false;
    const key = `${clamped}|${b}`;
    const now = performance.now();
    // Only send when something changed, plus a heartbeat every half second.
    if (key !== lastSent || b || now - lastAt > 500) {
      if (net.send({ t: "in", s: clamped, b })) { lastSent = key; lastAt = now; }
    }
  }, 1000 / 15);
}

function onHostMessage(msg) {
  if (msg.t === "welcome") {
    if (!msg.hasHost) showMsg("Waiting for the big screen", "Open the game on the laptop first, or check the code.");
  } else if (msg.t === "host") {
    if (!msg.online) showMsg("Big screen disconnected", "Waiting for it to come back…");
  } else if (msg.t === "error") {
    showMsg("Can't join", msg.reason);
  } else if (msg.t === "buzz") {
    try { navigator.vibrate?.(msg.ms || 40); } catch {}
  } else if (msg.t === "you") {
    document.documentElement.style.setProperty("--car", COLORS[msg.color % COLORS.length]);
    phase = msg.ph;
    cooling = msg.cool || 0;
    $("#boost").classList.toggle("cooling", cooling > 0);
    $("#boost").textContent = cooling > 0 ? `${cooling}` : "BOOST";
    $("#start-race").classList.toggle("hidden", !(phase === "lobby" || phase === "results"));
    $("#start-race").textContent = phase === "results" ? "Race again" : "Start race";
    if (phase === "lobby") showMsg("You're in!", "Look at the big screen. Anyone can tap Start race.");
    else if (phase === "countdown") showMsg(msg.cd > 0 ? String(Math.min(3, msg.cd)) : "GO!", "Get ready…");
    else if (phase === "racing") showMsg(msg.fin ? "Finished!" : `${ordinal(msg.place)} of ${msg.of}`, msg.fin ? "Waiting for the others" : `Lap ${Math.max(1, Math.min(3, msg.lap))} of 3`);
    else if (phase === "results") showMsg(`${ordinal(msg.place)} place`, "Nice race!");
  }
}

function showMsg(big, sub) {
  $("#big").textContent = big;
  if (!touchMode || !$("#sub").dataset.locked) $("#sub").textContent = sub;
}

function ordinal(n) {
  const s = ["th", "st", "nd", "rd"], v = n % 100;
  return n + (s[(v - 20) % 10] || s[v] || s[0]);
}

let wakeLock = null;
async function keepAwake() {
  try { wakeLock = await navigator.wakeLock?.request("screen"); } catch {}
  void wakeLock;
}
