// The "putt" controller layout (Lagoon Links), held sideways:
//   left   the map of the hole: point or drag where to aim; ◀ ▶ turn the aim a little at a time
//   middle your stroke, par, the score for the hole and the game so far
//   right  the PUTT pad, in one of three ways (Settings → Putt with):
//     pull   press the pad, drag down (back) and let go: the further, the harder
//     swing  hold the pad and swing the phone through like a putter (needs the gyroscope)
//     meter  hold the pad while the power bar sweeps; let go to putt
// Everyone putts at once on the big screen, so the pad works whenever your ball has stopped.
import { createHoleMap } from "./hole-map.js";
import { PuttStroke, PullBack, powerMeter } from "./putt-stroke.js";
import { motionSample } from "./motion.js";
import { COLORS } from "../sim/constants.js";
import { puttSpeed } from "../games/lagoon-links/sim/ball.js";
import { ROLL_DECEL, MAX_STROKES } from "../games/lagoon-links/constants.js";

const AIM_SEND_GAP = 100; // ms: tell the big screen where we're aiming at most 10 times a second
const NUDGE = Math.PI / 360; // half a degree a tap
const NUDGE_DELAY = 320, NUDGE_REPEAT = 60; // ms: holding ◀ or ▶ repeats after a moment, then speeds up
// Keep the aim within -π…π: the relay only passes angles in that range.
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// env: { $, send, puttMode(), showMsg, t, ordinal, feel(kind), vibrate(ms) }
export function createPuttLayout(env) {
  const { $, t } = env;
  let active = false;
  let myTurn = false;
  let aim = 0, sentAim = null, lastAimSend = 0;
  let pressing = false, pointer = null, meterStart = 0;
  let you = null;
  let noGyro = false; // this phone's motion events carry no rotation: swinging can't work
  const stroke = new PuttStroke();
  const pull = new PullBack();
  const pad = $("#putt-pad");
  const readout = $("#putt-aim-readout");
  const mode = () => (noGyro && env.puttMode() === "swing" ? "pull" : env.puttMode());

  const map = createHoleMap($("#hole-map"), {
    onAim: (a) => { aim = wrap(a); showAim(); },
    onTick: () => env.vibrate(5),
  });

  // The aim in words, like a compass: degrees left or right of straight up the hole.
  function showAim() {
    let deg = Math.round((aim * 180) / Math.PI);
    deg = ((deg + 540) % 360) - 180;
    readout.textContent = deg === 0 ? t("aimStraight") : t(deg < 0 ? "aimDegLeft" : "aimDegRight", { n: Math.abs(deg) });
    $("#hole-map").setAttribute("aria-label", `${t("holeMapLabel")} ${readout.textContent}`);
  }

  for (const [id, dir] of [["#putt-left", -1], ["#putt-right", 1]]) {
    const el = $(id);
    let timer = 0, held = 0;
    const stop = () => { clearTimeout(timer); el.classList.remove("pressed"); };
    const step = () => {
      aim = wrap(aim + dir * NUDGE * (held > 12 ? 4 : 1));
      held++;
      map.setAim(aim);
      showAim();
    };
    const repeat = () => { step(); timer = setTimeout(repeat, NUDGE_REPEAT); };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (!myTurn) return;
      el.classList.add("pressed");
      held = 0;
      step();
      env.vibrate(4);
      timer = setTimeout(repeat, NUDGE_DELAY);
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(ev, stop);
    el.addEventListener("click", (e) => { if (e.detail === 0 && myTurn) { held = 0; step(); } });
  }

  // ---------- The pad ----------
  pad.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!active || !myTurn || pressing) return;
    try { pad.setPointerCapture(e.pointerId); } catch {}
    pointer = e.pointerId;
    pressing = true;
    pad.classList.add("pressed");
    const now = performance.now();
    if (mode() === "meter") meterStart = now;
    else if (mode() === "swing") stroke.start(now);
    else {
      const r = pad.getBoundingClientRect();
      pull.start(e.clientX - r.left, e.clientY - r.top, r.height);
    }
  });
  pad.addEventListener("pointermove", (e) => {
    if (!pressing || e.pointerId !== pointer || !pull.active) return;
    const r = pad.getBoundingClientRect();
    pull.move(e.clientX - r.left, e.clientY - r.top);
    showPower(pull.level());
  });
  const release = (e) => {
    if (!pressing || (e && e.pointerId !== pointer)) return;
    pressing = false;
    pad.classList.remove("pressed");
    let shot = null;
    if (mode() === "meter") shot = { power: Math.max(0.02, powerMeter(performance.now() - meterStart)) };
    else if (mode() === "swing") {
      if (stroke.active) env.showMsg(t("yourPutt"), t("swingPuttHint"));
      stroke.cancel();
    } else shot = pull.finish();
    showPower(0);
    if (shot) puttIt(shot.power);
  };
  pad.addEventListener("pointerup", release);
  pad.addEventListener("pointercancel", release);
  pad.addEventListener("lostpointercapture", release);

  function puttIt(power) {
    if (!myTurn) return;
    env.send({ t: "putt", p: Math.round(power * 1000), a: Math.round(aim * 1000) });
    sentAim = Math.round(aim * 1000);
    myTurn = false;
    pressing = false;
    pad.classList.remove("pressed");
    env.feel("bump");
    paint();
    env.showMsg(t("rolling"), "");
  }

  // The gauge: how hard, and about how far that rolls on flat felt.
  function showPower(k) {
    pad.style.setProperty("--power", k.toFixed(3));
    const far = $("#putt-far");
    if (k <= 0) { far.textContent = ""; return; }
    const v = puttSpeed(k);
    far.textContent = t("puttDistance", { pct: Math.round(k * 100), m: Math.max(1, Math.round((v * v) / (2 * ROLL_DECEL))) });
  }

  // Every frame: send the aim when it changed (throttled, always the last value), and run the
  // meter while the pad is held.
  const tick = (now) => {
    if (active && myTurn) {
      const value = Math.round(aim * 1000);
      if (value !== sentAim && now - lastAimSend >= AIM_SEND_GAP) {
        env.send({ t: "aim", a: value });
        sentAim = value;
        lastAimSend = now;
      }
    }
    if (pressing && mode() === "meter") showPower(powerMeter(now - meterStart));
    else if (pressing && mode() === "swing") showPower(stroke.level());
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  const TITLES = { pull: ["puttPullTitle", "puttPull"], swing: ["puttSwingTitle", "puttSwing"], meter: ["puttMeterTitle", "puttMeter"] };
  function paint() {
    const m = mode();
    pad.disabled = !myTurn;
    pad.dataset.mode = m;
    map.setEnabled(myTurn);
    $("#putt-zone").classList.toggle("my-turn", myTurn);
    const [title, hint] = TITLES[m];
    pad.querySelector(".putt-pad-title").textContent = t(title);
    pad.querySelector(".putt-pad-hint").textContent = t(hint);
    showAim();
  }

  // The words for a score on a hole, in this phone's language.
  function scoreWords(strokes, par) {
    if (strokes === 1) return t("scoreAce");
    const d = strokes - par;
    const key = { "-3": "scoreAlbatross", "-2": "scoreEagle", "-1": "scoreBirdie", 0: "scorePar", 1: "scoreBogey", 2: "scoreDouble" }[d];
    return key ? t(key) : d < 0 ? t("scoreEagle") : t("scoreOver", { n: d });
  }
  const toPar = (d) => (d === 0 ? "E" : d > 0 ? `+${d}` : `−${-d}`);

  function message(msg) {
    const total = t("puttTotal", { total: msg.total ?? 0, par: toPar(msg.toPar ?? 0), place: env.ordinal(msg.place ?? 1), of: msg.of2 ?? 1 });
    if (msg.watching) return env.showMsg(t("watchingGame"), t("watchingGolfSub"));
    if (msg.ph === "results") return env.showMsg(t("placeFinal", { place: env.ordinal(msg.place) }), t("puttFinal", { total: msg.total, par: toPar(msg.toPar) }));
    if (msg.ph === "intro") return env.showMsg(t("holeOf", { n: msg.n, of: msg.of }), t("parName", { par: msg.par }));
    if (msg.done) {
      const words = msg.score > MAX_STROKES ? t("pickedUp") : scoreWords(msg.score, msg.par);
      return env.showMsg(words, msg.ph === "scorecard" ? total : `${t("waitingOthersHole")} · ${total}`);
    }
    if (msg.ph === "scorecard") return env.showMsg(t("timeUp"), total);
    const info = t("strokeInfo", { n: (msg.strokes ?? 0) + 1, par: msg.par, left: msg.left ?? MAX_STROKES });
    if (msg.bs === "water") return env.showMsg(t("inTheWater"), info);
    if (myTurn) return env.showMsg(t("yourPutt"), info);
    if (msg.bs === "roll" || msg.bs === "pipe") return env.showMsg(t("rolling"), info);
    env.showMsg(t("holeOf", { n: msg.n, of: msg.of }), info);
  }

  return {
    name: "putt",
    settingsLegend: "puttWith",
    enter() { active = true; paint(); },
    leave() { active = false; pressing = false; stroke.cancel(); pull.cancel(); showPower(0); },
    settingsChanged() { pressing = false; stroke.cancel(); pull.cancel(); showPower(0); paint(); },
    onMotion(e) {
      if (!e.rotationRate || e.rotationRate.alpha == null) {
        if (!noGyro && env.puttMode() === "swing") { noGyro = true; paint(); env.showMsg(t("yourPutt"), t("noGyro")); }
        return;
      }
      if (!stroke.active) return;
      const shot = stroke.add(motionSample(e));
      if (shot) puttIt(shot.power);
    },
    // The game part of the host's "you" message (the lobby is handled by play.js).
    onYou(msg) {
      you = msg;
      const turnStarted = msg.turn && !myTurn;
      myTurn = !!msg.turn;
      if (msg.hole != null) map.setHole(msg.hole);
      map.setBall((msg.x ?? 0) / 1000, (msg.z ?? 0) / 1000, COLORS[(msg.color ?? 0) % COLORS.length]);
      if (turnStarted) {
        aim = wrap((msg.aim ?? 0) / 1000);
        sentAim = msg.aim ?? 0;
        map.setAim(aim);
      }
      if (!myTurn) { pressing = false; stroke.cancel(); pull.cancel(); showPower(0); }
      paint();
      message(msg);
    },
    relabel() { paint(); if (you) message(you); },
  };
}
