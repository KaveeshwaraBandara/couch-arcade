// The racing gamepad (Tilt Racers), held sideways like a console controller:
//
//   left thumb                                   right thumb
//   steering: a touch stick or ◀ ▶               BOOST  (tap; hold in a corner to drift)
//   (or tilt the whole phone like a wheel,        GAS    (big pedal: hold to go)
//    then DRIFT and BRAKE sit here instead)       DRIFT, BRAKE, item, camera
//
// play.js shows it when the game's controllerConfig() says layout "wheel".
import { LAPS } from "../sim/constants.js";
import { wheelAngle, wrapDeg, circularMeanDeg, spreadDeg, shapeSteering, DEFAULT_SHAPING } from "./steering.js";
import { screenAngle } from "./motion.js";
import { InputSender } from "./input-sender.js";
import { ITEM_INFO } from "./item-icons.js";

const CALIBRATE_MS = 1500;
const STICK_RANGE = 0.32; // sliding this much of the stick area's width = full steering lock
const TAP_BUZZ = 8; // ms: a tiny vibration on each button press, like a real controller's click

// env: { $, send, store, pad(), steerMode(), showMsg, t, ordinal }
export function createWheelLayout(env) {
  const { $, t } = env;
  let tilt = 0; // -1..1 from the motion sensors
  let touch = 0; // -1..1 from the ◀ ▶ buttons
  let stick = 0; // -1..1 from the touch stick
  let shaping = shapingFor(env.pad());
  let lastOrientationAt = 0;
  let phase = "lobby";
  let active = false;
  const held = { gas: false, brake: false, drift: false, boost: false };

  // The wheel angle that counts as "straight ahead", so people can hold the phone however they like.
  // Saved on this device; re-measured after joining and whenever they tap Re-center.
  let center = Number(env.store.get("ca-center")) || 0;
  let calibrating = null; // { samples: [] } while measuring

  function shapingFor(pad) {
    return { ...DEFAULT_SHAPING, sensitivity: pad.sensitivity, invert: pad.invert };
  }

  // Shows "Hold your phone like a wheel" for 1.5 seconds and takes the average angle as center.
  function calibrate() {
    if (!active || env.steerMode() !== "tilt") return;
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
  // Controls go out as soon as they change (see InputSender for the limits that keep it cheap).
  const sender = new InputSender(env.send);
  const steerValue = () => {
    const mode = env.steerMode();
    return Math.round((mode === "tilt" ? tilt : mode === "stick" ? stick : touch) * 100);
  };
  // Easy mode (auto gas) still sends pedals: full gas unless braking, so BRAKE always works.
  function pedals() {
    const auto = env.pad().autoGas;
    const brake = held.brake ? 100 : 0;
    const gas = brake ? 0 : auto || held.gas ? 100 : 0;
    return { g: gas, k: brake, d: held.drift };
  }
  // Controls only matter from the countdown to the finish; outside that, sending them would just
  // spend the relay's free budget.
  const inputLive = () => active && (phase === "countdown" || phase === "racing");
  function pushInput(boost = false) {
    if (inputLive()) sender.update(steerValue(), performance.now(), boost, held.boost, pedals());
  }
  setInterval(() => { if (inputLive()) sender.tick(performance.now()); }, 25);

  const buzz = () => { if (env.pad().vibration) try { navigator.vibrate?.(TAP_BUZZ); } catch {} };

  // A button you hold: pressed while a finger is on it (even if it slides off and back).
  function holdButton(el, onDown, onUp) {
    const down = (e) => {
      e.preventDefault();
      el.setPointerCapture?.(e.pointerId); // letting go anywhere still counts as letting go
      el.classList.add("pressed");
      buzz();
      onDown();
    };
    const up = () => {
      if (!el.classList.contains("pressed")) return;
      el.classList.remove("pressed");
      onUp();
    };
    el.addEventListener("pointerdown", down);
    el.addEventListener("pointerup", up);
    el.addEventListener("pointercancel", up);
    el.addEventListener("lostpointercapture", up);
    el.addEventListener("contextmenu", (e) => e.preventDefault()); // long press: no menu
  }
  const pedal = (id, key) => holdButton($(id), () => { held[key] = true; pushInput(); }, () => { held[key] = false; pushInput(); });
  pedal("#gas", "gas");
  pedal("#brake", "brake");
  pedal("#drift", "drift");
  holdButton($("#left"), () => { touch = -1; pushInput(); }, () => { if (touch === -1) touch = 0; pushInput(); });
  holdButton($("#right"), () => { touch = 1; pushInput(); }, () => { if (touch === 1) touch = 0; pushInput(); });
  // Tap = boost (when it's recharged). Hold while steering hard = drift; let go for a mini-boost.
  // The host decides which, so we always send the press and whether it's still held.
  const boost = $("#boost");
  holdButton(boost, () => { held.boost = true; pushInput(true); }, () => { held.boost = false; pushInput(); });
  $("#use").addEventListener("pointerdown", (e) => { e.preventDefault(); buzz(); env.send({ t: "use" }); });
  $("#cam").addEventListener("click", () => { buzz(); env.send({ t: "cam" }); });

  // Touch stick: put a thumb down anywhere in the area and slide left or right from there.
  const stickEl = $("#stick"), knob = $("#stick .knob");
  let stickFrom = null;
  stickEl.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    stickEl.setPointerCapture?.(e.pointerId);
    stickFrom = { x: e.clientX, id: e.pointerId };
    stickEl.classList.add("pressed");
    stickEl.style.setProperty("--from", `${e.clientX - stickEl.getBoundingClientRect().left}px`);
  });
  stickEl.addEventListener("pointermove", (e) => {
    if (!stickFrom || e.pointerId !== stickFrom.id) return;
    const range = stickEl.clientWidth * STICK_RANGE / Math.max(0.5, env.pad().sensitivity);
    let x = Math.max(-1, Math.min(1, (e.clientX - stickFrom.x) / range));
    x = Math.abs(x) < 0.06 ? 0 : x; // a small dead zone so resting thumbs don't steer
    x = 0.65 * x + 0.35 * x * x * x; // finer control near the middle
    stick = env.pad().invert ? -x : x;
    pushInput();
  });
  const stickUp = (e) => {
    if (!stickFrom || (e.pointerId != null && e.pointerId !== stickFrom.id)) return;
    stickFrom = null;
    stick = 0;
    stickEl.classList.remove("pressed");
    pushInput();
  };
  stickEl.addEventListener("pointerup", stickUp);
  stickEl.addEventListener("pointercancel", stickUp);
  stickEl.addEventListener("lostpointercapture", stickUp);

  // DRIFT and BRAKE go under whichever thumb is free: the left one when tilting, otherwise the
  // right one (the left one is steering).
  function arrange() {
    const mode = env.steerMode(), pad = env.pad();
    const left = $("#pad-left"), right = $("#pad-right");
    const target = mode === "tilt" ? left : right;
    for (const id of ["#drift", "#brake"]) if ($(id).parentElement !== target) target.prepend($(id));
    document.body.dataset.steer = mode;
    document.body.classList.toggle("left-handed", pad.leftHanded);
    document.body.classList.toggle("auto-gas", pad.autoGas);
    $("#stick").classList.toggle("hidden", mode !== "stick");
    $("#touch-steer").classList.toggle("hidden", mode !== "buttons");
    $("#wheel").classList.toggle("hidden", mode !== "tilt");
  }

  // Shows the held item on the item button (or hides it when your hands are empty).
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

  // The steering picture follows the steering every frame.
  const wheel = $("#wheel");
  const drawWheel = () => {
    if (active) {
      const v = steerValue();
      wheel.style.transform = `rotate(${v * 0.9}deg)`;
      knob.style.transform = `translateX(${(v / 100) * stickEl.clientWidth * STICK_RANGE * 0.9}px)`;
    }
    requestAnimationFrame(drawWheel);
  };
  drawWheel();

  return {
    name: "wheel",
    settingsLegend: "steerWith",
    calibrate,
    enter() {
      active = true;
      arrange();
      calibrate();
    },
    leave() {
      active = false;
      touch = tilt = stick = 0;
      for (const k of Object.keys(held)) held[k] = false;
      $("#calibrate").classList.add("hidden");
    },
    settingsChanged(pad, switchedToTilt) {
      shaping = shapingFor(pad);
      arrange();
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
      if (env.steerMode() === "tilt") pushInput();
    },
    // The race part of the host's "you" message (the lobby is handled by play.js).
    onYou(msg) {
      phase = msg.ph;
      const cooling = msg.cool || 0;
      showItem(phase === "racing" && !msg.fin ? msg.item : null);
      boost.classList.toggle("cooling", cooling > 0);
      boost.querySelector(".n").textContent = cooling > 0 ? `${cooling}` : "";
      // Before the start, the GAS pedal pulses so new players know to hold it.
      document.body.classList.toggle("hint-gas", phase === "countdown" && !env.pad().autoGas);
      if (phase === "countdown") env.showMsg(msg.cd > 0 ? String(Math.min(3, msg.cd)) : "GO!", env.pad().autoGas ? t("getReady") : t("holdGas"));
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
