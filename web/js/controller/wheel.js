// The "wheel" controller layout (Tilt Racers): tilt to steer (or ◀ ▶ buttons), BOOST (tap to boost,
// hold to drift) and USE for items. play.js shows it when the game's controllerConfig() says so.
import { LAPS } from "../sim/constants.js";
import { wheelAngle, wrapDeg, circularMeanDeg, spreadDeg, shapeSteering, DEFAULT_SHAPING } from "./steering.js";
import { screenAngle } from "./motion.js";
import { InputSender } from "./input-sender.js";
import { ITEM_INFO } from "./item-icons.js";

const CALIBRATE_MS = 1500;

// env: { $, send, store, pad(), buttonsMode(), showMsg, t, ordinal }
export function createWheelLayout(env) {
  const { $, t } = env;
  let tilt = 0; // -1..1 from the motion sensors
  let touch = 0; // -1..1 from the arrow buttons
  let shaping = shapingFor(env.pad());
  let lastOrientationAt = 0;
  let phase = "lobby";
  let active = false;

  // The wheel angle that counts as "straight ahead", so people can hold the phone however they like.
  // Saved on this device; re-measured after joining and whenever they tap Re-center.
  let center = Number(env.store.get("ca-center")) || 0;
  let calibrating = null; // { samples: [] } while measuring

  function shapingFor(pad) {
    return { ...DEFAULT_SHAPING, sensitivity: pad.sensitivity, invert: pad.invert };
  }

  // Shows "Hold your phone like a wheel" for 1.5 seconds and takes the average angle as center.
  function calibrate() {
    if (!active || env.buttonsMode()) return;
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
        env.store.set("ca-center", center.toFixed(1));
      }
    }, CALIBRATE_MS);
  }
  $("#recenter").addEventListener("click", calibrate);
  $("#settings-recenter").addEventListener("click", () => { $("#settings").close(); calibrate(); });

  // ---------- Sending input ----------
  // Steering goes out as soon as it changes (see InputSender for the limits that keep it cheap).
  const sender = new InputSender(env.send);
  const steerValue = () => Math.round((env.buttonsMode() ? touch : tilt) * 100);
  let boostHeld = false;
  // Steering only matters from the countdown to the finish; outside that, sending it would just
  // spend the relay's free budget.
  const inputLive = () => active && (phase === "countdown" || phase === "racing");
  function pushInput(boost = false) {
    if (inputLive()) sender.update(steerValue(), performance.now(), boost, boostHeld);
  }
  setInterval(() => { if (inputLive()) sender.tick(performance.now()); }, 25);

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

  // Tap = boost (when it's recharged). Hold while steering hard = drift; let go for a mini-boost.
  // The host decides which, so we always send the press and whether it's still held.
  const boost = $("#boost");
  boost.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    boost.setPointerCapture?.(e.pointerId); // so letting go anywhere still counts as letting go
    boostHeld = true;
    pushInput(true);
    boost.classList.add("pressed");
  });
  const unpress = () => {
    if (boostHeld) { boostHeld = false; pushInput(); }
    boost.classList.remove("pressed");
  };
  boost.addEventListener("pointerup", unpress);
  boost.addEventListener("pointercancel", unpress);
  boost.addEventListener("lostpointercapture", unpress);
  $("#use").addEventListener("pointerdown", (e) => { e.preventDefault(); env.send({ t: "use" }); });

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

  // The on-screen wheel follows the steering every frame.
  const wheel = $("#wheel");
  const drawWheel = () => {
    if (active) wheel.style.transform = `rotate(${steerValue() * 0.9}deg)`;
    requestAnimationFrame(drawWheel);
  };
  drawWheel();

  return {
    name: "wheel",
    settingsLegend: "steerWith",
    calibrate,
    enter() {
      active = true;
      calibrate();
    },
    leave() {
      active = false;
      touch = tilt = 0;
      $("#calibrate").classList.add("hidden");
    },
    settingsChanged(pad, switchedToTilt) {
      shaping = shapingFor(pad);
      if (switchedToTilt) calibrate(); // measure straight ahead first
    },
    onOrientation(e) {
      const now = performance.now();
      const dt = lastOrientationAt ? Math.min(0.1, (now - lastOrientationAt) / 1000) : 1 / 60;
      lastOrientationAt = now;
      const w = wheelAngle(e.beta, e.gamma, screenAngle());
      if (w.flat < 0.25) { tilt = 0; return; } // lying flat on a table: no steering
      if (calibrating) calibrating.samples.push(w.deg);
      tilt = shapeSteering(wrapDeg(w.deg - center), tilt, dt, shaping);
      pushInput();
    },
    // The race part of the host's "you" message (the lobby is handled by play.js).
    onYou(msg) {
      phase = msg.ph;
      const cooling = msg.cool || 0;
      showItem(phase === "racing" && !msg.fin ? msg.item : null);
      boost.classList.toggle("cooling", cooling > 0);
      boost.textContent = cooling > 0 ? `${cooling}` : "BOOST";
      if (phase === "countdown") env.showMsg(msg.cd > 0 ? String(Math.min(3, msg.cd)) : "GO!", t("getReady"));
      else if (phase === "racing") {
        env.showMsg(
          msg.fin ? t("finished") : t("placeOf", { place: env.ordinal(msg.place), total: msg.of }),
          msg.fin ? t("waitingOthers") : t("lapOf", { lap: Math.max(1, Math.min(LAPS, msg.lap)), laps: LAPS }),
        );
      } else if (phase === "results") env.showMsg(t("placeFinal", { place: env.ordinal(msg.place) }), t("niceRace"));
    },
    relabel() {
      const item = shownItem;
      shownItem = undefined;
      showItem(item);
    },
  };
}
