// The "arena" controller layout (Saucer Sumo), held sideways like a gamepad:
//   left   drive, one of three ways (Settings → Drive with):
//            stick    put a thumb down anywhere and slide: the stick appears under your thumb
//            tilt     tip the phone like a tray (needs the motion sensors)
//            buttons  an 8-way pad: press toward where you want to go
//   middle in or out, round wins, knock-outs
//   right  DASH (tap: a burst of speed that rams; a ring shows it recharging) and BRACE (hold:
//          heavy and hard to push while the bar lasts; run it dry and you must let go first)
//
// play.js shows it when the game's controllerConfig() says layout "arena".
import { DASH_COOLDOWN, BRACE_MAX, BRACE_REFILL } from "../games/saucer-sumo/constants.js";
import { screenAngle } from "./motion.js";

// Controls go out when they change, at most 20 times a second, and every half second when nothing
// changes (so the host knows we're still here): the same budget as the racing gamepad.
const SEND_GAP = 50;
const HEARTBEAT = 500;
const MOVE_STEP = 4; // out of ±100: smaller wobbles of the stick aren't worth a message
const STICK_REACH = 0.3; // of the drive area's shorter side: how far a thumb slides for full speed
const STICK_FOLLOW = 1.3; // drag further than this (× reach) and the stick follows your thumb
const TILT_FULL = 0.36; // tipping the phone about 21° from how you held it = full speed
const CALIBRATE_MS = 1200;
const TAP_BUZZ = 8; // ms: a tiny click you can feel on each press

// env: { $, t, send, pad(), arenaMode(), showMsg, ordinal, vibrate(ms) }
export function createArenaLayout(env) {
  const { $, t } = env;
  let active = false;
  let phase = "lobby";
  let brace = false, braceBar = 1, braceSpent = false;
  let dashPending = false, coolUntil = 0, wasCooling = false;
  let stick = [0, 0], tilt = [0, 0], dpad = [0, 0];
  const mode = () => env.arenaMode();
  const buzz = () => env.vibrate(TAP_BUZZ);

  // ---------- Sending ----------
  const sent = { x: null, y: null, b: null, at: -Infinity };
  const inputLive = () => active && (phase === "countdown" || phase === "fight" || phase === "roundOver");
  function driveValue() {
    const [x, y] = mode() === "tilt" ? tilt : mode() === "buttons" ? dpad : stick;
    return [Math.round(x * 100), Math.round(y * 100)];
  }
  function tick(now = performance.now()) {
    if (!inputLive() || now - sent.at < SEND_GAP) return;
    const [x, y] = driveValue();
    const still = x === 0 && y === 0, wasStill = sent.x === 0 && sent.y === 0;
    const changed = sent.x === null || still !== wasStill || brace !== sent.b
      || Math.abs(x - sent.x) >= MOVE_STEP || Math.abs(y - sent.y) >= MOVE_STEP;
    if (!changed && !dashPending && now - sent.at < HEARTBEAT) return;
    if (!env.send({ t: "in", x, y, d: dashPending, b: brace })) return;
    Object.assign(sent, { x, y, b: brace, at: now });
    dashPending = false;
  }
  setInterval(() => tick(), 25);

  // ---------- Stick: wherever the thumb lands ----------
  const area = $("#arena-stick"), base = area.querySelector(".base"), knob = area.querySelector(".knob");
  let finger = null; // { id, x, y }: the pointer and where the stick's middle is
  const reach = () => Math.max(40, Math.min(area.clientWidth, area.clientHeight) * STICK_REACH);
  function placeBase() {
    const r = area.getBoundingClientRect();
    base.style.setProperty("--r", `${reach()}px`);
    base.style.left = `${finger.x - r.left}px`;
    base.style.top = `${finger.y - r.top}px`;
  }
  area.addEventListener("pointerdown", (e) => {
    if (finger) return;
    e.preventDefault();
    try { area.setPointerCapture(e.pointerId); } catch {}
    finger = { id: e.pointerId, x: e.clientX, y: e.clientY };
    area.classList.add("pressed");
    placeBase();
    stickMove(e);
  });
  function stickMove(e) {
    if (!finger || e.pointerId !== finger.id) return;
    const R = reach();
    let dx = e.clientX - finger.x, dy = e.clientY - finger.y;
    const d = Math.hypot(dx, dy);
    // Slide well past the edge and the stick comes along, so turning back is instant.
    if (d > R * STICK_FOLLOW) {
      const k = (d - R * STICK_FOLLOW) / d;
      finger.x += dx * k;
      finger.y += dy * k;
      dx = e.clientX - finger.x;
      dy = e.clientY - finger.y;
      placeBase();
    }
    const len = Math.hypot(dx, dy) / R;
    const s = len > 1 ? 1 / len : 1;
    stick = [(dx / R) * s, (-dy / R) * s];
    knob.style.transform = `translate(${stick[0] * R}px, ${-stick[1] * R}px)`;
    tick();
  }
  area.addEventListener("pointermove", stickMove);
  const stickUp = (e) => {
    if (!finger || (e.pointerId != null && e.pointerId !== finger.id)) return;
    finger = null;
    stick = [0, 0];
    knob.style.transform = "";
    base.style.left = base.style.top = ""; // the resting ring goes back to the middle
    area.classList.remove("pressed");
    tick();
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) area.addEventListener(type, stickUp);

  // ---------- 8-way pad ----------
  const pad = $("#arena-dpad");
  let padId = null;
  function padMove(e) {
    if (e.pointerId !== padId) return;
    const r = pad.getBoundingClientRect();
    const dx = e.clientX - (r.left + r.width / 2), dy = e.clientY - (r.top + r.height / 2);
    if (Math.hypot(dx, dy) < Math.min(r.width, r.height) * 0.12) {
      dpad = [0, 0];
      pad.dataset.dir = "";
    } else {
      // Snap to the nearest of eight directions.
      const k = Math.round(Math.atan2(-dy, dx) / (Math.PI / 4));
      const a = k * (Math.PI / 4);
      dpad = [Math.round(Math.cos(a) * 100) / 100, Math.round(Math.sin(a) * 100) / 100];
      pad.dataset.dir = String((k + 8) % 8);
    }
    tick();
  }
  pad.addEventListener("pointerdown", (e) => {
    if (padId !== null) return;
    e.preventDefault();
    try { pad.setPointerCapture(e.pointerId); } catch {}
    padId = e.pointerId;
    buzz();
    padMove(e);
  });
  pad.addEventListener("pointermove", padMove);
  const padUp = (e) => {
    if (e.pointerId !== padId) return;
    padId = null;
    dpad = [0, 0];
    pad.dataset.dir = "";
    tick();
  };
  for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) pad.addEventListener(type, padUp);

  // ---------- Tilt: the phone is a tray ----------
  // Which way is "down" across the screen, from the motion sensors: the device's up vector from
  // beta and gamma, turned to match the screen (the phone is sideways).
  let rest = null; // that vector as the phone was held when calibrated
  let calibrating = null;
  function downOnScreen(beta, gamma) {
    const b = (beta * Math.PI) / 180, g = (gamma * Math.PI) / 180;
    const ux = -Math.cos(b) * Math.sin(g), uy = Math.sin(b), uz = Math.cos(b) * Math.cos(g);
    const a = (screenAngle() * Math.PI) / 180;
    return [-(ux * Math.cos(a) - uy * Math.sin(a)), -(ux * Math.sin(a) + uy * Math.cos(a)), -uz];
  }
  function calibrate() {
    if (!active || mode() !== "tilt") return;
    calibrating = { samples: [] };
    const el = $("#calibrate");
    el.querySelector(".big-msg").textContent = t("calibrateTray");
    el.querySelector("p").textContent = t("calibrateTrayText");
    el.classList.remove("hidden", "run");
    void el.offsetWidth;
    el.classList.add("run");
    setTimeout(() => {
      const { samples } = calibrating ?? { samples: [] };
      calibrating = null;
      el.classList.add("hidden");
      if (samples.length >= 4) rest = [0, 1, 2].map((i) => samples.reduce((s, v) => s + v[i], 0) / samples.length);
    }, CALIBRATE_MS);
  }
  $("#recenter").addEventListener("click", calibrate);
  $("#settings-recenter").addEventListener("click", () => { $("#settings").close(); calibrate(); });

  // ---------- DASH and BRACE ----------
  const dashEl = $("#arena-dash"), braceEl = $("#arena-brace");
  function hold(el, onDown, onUp) {
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      try { el.setPointerCapture(e.pointerId); } catch {}
      el.classList.add("pressed");
      buzz();
      onDown();
    });
    const up = () => {
      if (!el.classList.contains("pressed")) return;
      el.classList.remove("pressed");
      onUp();
    };
    for (const type of ["pointerup", "pointercancel", "lostpointercapture"]) el.addEventListener(type, up);
    el.addEventListener("contextmenu", (e) => e.preventDefault());
  }
  hold(dashEl, () => { if (performance.now() >= coolUntil) { dashPending = true; tick(); } }, () => {});
  hold(braceEl, () => { brace = true; tick(); }, () => { brace = false; braceSpent = false; tick(); });

  // The dash ring and the brace bar, every frame. The brace bar is worked out here the same way
  // the host does it, so it moves smoothly instead of jumping twice a second.
  let last = performance.now();
  function draw(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (active) {
      const cooling = now < coolUntil;
      dashEl.style.setProperty("--cd", cooling ? String((coolUntil - now) / (DASH_COOLDOWN * 1000)) : "0");
      dashEl.classList.toggle("cooling", cooling);
      if (wasCooling && !cooling) {
        // Ready again: a pulse you can see and a tick you can feel.
        dashEl.classList.remove("ready");
        void dashEl.offsetWidth;
        dashEl.classList.add("ready");
        env.vibrate(15);
      }
      wasCooling = cooling;
      if (brace && braceBar <= 0) braceSpent = true;
      const bracing = brace && !braceSpent && inputLive();
      braceBar = bracing ? Math.max(0, braceBar - dt / BRACE_MAX) : Math.min(1, braceBar + BRACE_REFILL * dt);
      braceEl.style.setProperty("--bar", braceBar.toFixed(3));
      braceEl.classList.toggle("spent", braceSpent && brace);
      braceEl.classList.toggle("bracing", bracing);
    }
    requestAnimationFrame(draw);
  }
  requestAnimationFrame(draw);

  let arranged = null;
  function arrange() {
    const m = mode();
    // Switched to tilting: first measure how the phone is held.
    if (m === "tilt" && arranged !== "tilt" && arranged !== null) setTimeout(calibrate, 0);
    arranged = m;
    document.body.dataset.drive = m;
    document.body.classList.toggle("left-handed", env.pad().leftHanded);
    area.classList.toggle("hidden", m !== "stick");
    pad.classList.toggle("hidden", m !== "buttons");
    $("#arena-tray").classList.toggle("hidden", m !== "tilt");
    $("#recenter").classList.toggle("hidden", m !== "tilt");
  }

  const score = (msg) => t("sumoScore", { wins: msg.wins ?? 0, need: msg.need ?? 3, kos: msg.kos ?? 0 });

  return {
    name: "arena",
    settingsLegend: "driveWith",
    calibrate,
    enter() {
      active = true;
      arranged = null;
      arrange();
      calibrate();
    },
    leave() {
      active = false;
      stick = [0, 0];
      dpad = [0, 0];
      brace = false;
      finger = null;
      padId = null;
      const el = $("#calibrate");
      el.classList.add("hidden");
      el.querySelector(".big-msg").textContent = t("calibrateTitle");
      el.querySelector("p").textContent = t("calibrateText");
      delete document.body.dataset.drive;
      document.body.classList.remove("sumo-out");
    },
    settingsChanged() {
      arrange();
    },
    onOrientation(e) {
      const v = downOnScreen(e.beta, e.gamma);
      if (calibrating) calibrating.samples.push(v);
      if (!rest) return;
      let x = (v[0] - rest[0]) / TILT_FULL, y = -(v[1] - rest[1]) / TILT_FULL;
      const len = Math.hypot(x, y);
      if (len < 0.1) x = y = 0; // a steady hand isn't a move
      else if (len > 1) { x /= len; y /= len; }
      tilt = [x, y];
      const ball = $("#arena-tray .ball");
      ball.style.transform = `translate(${x * 34}px, ${-y * 34}px)`;
      if (mode() === "tilt") tick();
    },
    // The host's buzzes: "boost" means our dash went off, so the ring starts recharging.
    onBuzz(kind) {
      if (kind === "boost") coolUntil = performance.now() + DASH_COOLDOWN * 1000;
    },
    // The game part of the host's "you" message (the lobby is handled by play.js).
    onYou(msg) {
      if (msg.ph !== phase && msg.ph === "countdown") { braceBar = 1; coolUntil = 0; } // a fresh round
      phase = msg.ph;
      const out = msg.inGame && !msg.alive && (phase === "fight" || phase === "roundOver");
      document.body.classList.toggle("sumo-out", out || !!msg.watching);
      if (msg.watching) env.showMsg(t("watchingGame"), t("sumoWatchSub"));
      else if (phase === "countdown") env.showMsg(t("sumoRound", { n: msg.round }), t("sumoGetReady"));
      else if (phase === "fight") env.showMsg(msg.alive ? t("sumoIn") : t("sumoOut"), msg.alive ? score(msg) : t("sumoOutSub"));
      else if (phase === "roundOver") {
        env.showMsg(msg.me ? t("sumoYouWin") : msg.winner ? t("sumoWinner", { name: msg.winner }) : t("sumoDraw"), score(msg));
      } else if (phase === "results") {
        env.showMsg(msg.place === 1 ? t("sumoChampion") : t("placeFinal", { place: env.ordinal(msg.place) }), score(msg));
      }
    },
    relabel() {},
  };
}
