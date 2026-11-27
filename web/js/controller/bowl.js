// The "bowl" controller layout (Strike Night): aim with ◀ ▶, then hold the pad, swing your arm like
// bowling and let go. Speed comes from how hard you swing, curve from turning your wrist.
// Buttons mode (no motion sensors, or by choice): hold the pad to charge a power meter, let go to
// bowl, and pick the curve with three buttons.
import { SwingDetector, motionSample } from "./motion.js";

const AIM_SPEED = 1.1; // aim units (-1..1) per second while holding ◀ or ▶
const METER_PERIOD = 1400; // ms for the power meter to go up and down once
const CURVES = { left: -0.6, straight: 0, right: 0.6 };

// env: { $, send, buttonsMode(), showMsg, t, ordinal }
export function createBowlLayout(env) {
  const { $, t } = env;
  let active = false;
  let myTurn = false;
  let aim = 0, aimDir = 0, sentAim = null, lastAimSend = 0;
  let curve = "straight";
  let meterStart = 0;
  let pressing = false;
  const detector = new SwingDetector();
  const gravity = [0, 0, 0];
  const pad = $("#bowl-pad");

  // ---------- Aim ----------
  const aimHold = (el, dir) => {
    const on = (e) => { e.preventDefault(); aimDir = dir; el.classList.add("pressed"); };
    const off = (e) => { e.preventDefault(); if (aimDir === dir) aimDir = 0; el.classList.remove("pressed"); };
    el.addEventListener("pointerdown", on);
    el.addEventListener("pointerup", off);
    el.addEventListener("pointercancel", off);
    el.addEventListener("pointerleave", off);
  };
  aimHold($("#aim-left"), -1);
  aimHold($("#aim-right"), 1);

  // ---------- Curve (buttons mode) ----------
  for (const r of document.querySelectorAll('input[name="curve"]')) {
    r.addEventListener("change", () => { curve = r.value; });
  }

  // ---------- The pad: hold, swing, let go ----------
  pad.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!active || !myTurn) return;
    pad.setPointerCapture?.(e.pointerId);
    pressing = true;
    pad.classList.add("pressed");
    if (env.buttonsMode()) meterStart = performance.now();
    else detector.start(performance.now());
  });
  const release = () => {
    if (!pressing) return;
    pressing = false;
    pad.classList.remove("pressed");
    let throwIt = null;
    if (env.buttonsMode()) {
      throwIt = { speed: Math.max(0.15, meterValue()), curve: CURVES[curve] };
    } else {
      const swing = detector.finish(performance.now());
      if (swing.valid) throwIt = swing;
      else env.showMsg(t("yourTurn"), t("swingHarder"));
    }
    setMeter(0);
    if (throwIt) {
      env.send({ t: "bowl", s: Math.round(throwIt.speed * 100), c: Math.round(throwIt.curve * 100) });
      myTurn = false;
      paint();
      env.showMsg(t("rolling"), "");
    }
  };
  pad.addEventListener("pointerup", release);
  pad.addEventListener("pointercancel", release);
  pad.addEventListener("lostpointercapture", release);

  // The power meter sweeps up and down while the pad is held (buttons mode).
  const meterValue = () => {
    const phase = ((performance.now() - meterStart) % METER_PERIOD) / METER_PERIOD;
    return phase < 0.5 ? phase * 2 : 2 - phase * 2;
  };
  const setMeter = (v) => pad.style.setProperty("--power", v.toFixed(3));

  // Every frame: move the aim while ◀ or ▶ is held, and fill the meter while charging.
  let last = performance.now();
  const tick = (now) => {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (active && myTurn && aimDir) {
      aim = Math.max(-1, Math.min(1, aim + aimDir * AIM_SPEED * dt));
      const value = Math.round(aim * 100);
      // Tell the big screen where we're aiming, at most 10 times a second and only when it moves.
      if (value !== sentAim && now - lastAimSend > 100) {
        env.send({ t: "aim", x: value });
        sentAim = value;
        lastAimSend = now;
      }
    }
    if (pressing && env.buttonsMode()) setMeter(meterValue());
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  function paint() {
    pad.disabled = !myTurn;
    $("#bowl-zone").classList.toggle("my-turn", myTurn);
    $("#curve-pick").classList.toggle("hidden", !env.buttonsMode());
    pad.querySelector(".bowl-pad-hint").textContent = env.buttonsMode() ? t("bowlPadButtons") : t("bowlPadSwing");
  }

  return {
    name: "bowl",
    settingsLegend: "bowlWith",
    enter() { active = true; paint(); },
    leave() { active = false; pressing = false; aimDir = 0; },
    settingsChanged() { paint(); },
    onMotion(e) {
      const s = motionSample(e, gravity);
      if (detector.active) detector.add(s);
    },
    // The game part of the host's "you" message (the lobby is handled by play.js).
    onYou(msg) {
      const turnStarted = msg.turn && !myTurn;
      myTurn = !!msg.turn;
      if (turnStarted) { aim = (msg.aim ?? 0) / 100; sentAim = Math.round(aim * 100); }
      paint();
      if (msg.watching) {
        env.showMsg(t("watchingGame"), t("watchingGameSub"));
      } else if (msg.ph === "results") {
        env.showMsg(t("placeFinal", { place: env.ordinal(msg.place) }), t("pointsTotal", { n: msg.total }));
      } else if (msg.last) {
        // Right after a strike or spare its points aren't known yet (they wait for the next balls).
        env.showMsg(resultWords(msg.last), msg.total ? t("pointsTotal", { n: msg.total }) : "");
      } else if (myTurn) {
        env.showMsg(t("yourTurn"), t("frameBall", { frame: msg.frame, ball: msg.ball }));
      } else if (msg.rolling && msg.mine) {
        env.showMsg(t("rolling"), "");
      } else if (msg.bowler) {
        env.showMsg(t("waitingBowler", { name: msg.bowler }), t("pointsTotal", { n: msg.total }));
      }
    },
    relabel() { paint(); },
  };

  // What the bowler's last ball did, in words (the big screen shows the same).
  function resultWords(last) {
    if (last.mark === "X") return t("resultStrike");
    if (last.mark === "/") return t("resultSpare");
    if (last.mark === "skip") return t("resultSkipped");
    if (last.pins === 0) return t(last.gutter ? "resultGutter" : "resultMiss");
    return last.pins === 1 ? t("resultOnePin") : t("resultPins", { n: last.pins });
  }
}
