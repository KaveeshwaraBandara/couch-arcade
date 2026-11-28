// The "bowl" controller layout (Strike Night), held sideways like a gamepad:
//   left   a little lane: drag across it (or tap ◀ ▶) to choose where to bowl from
//   middle whose turn it is, and how your last ball went (speed, hook, pins)
//   right  the bowling pad, in one of three ways (Settings → Bowl with):
//     swing    hold the pad, swing your arm like bowling and let go; speed from how hard you
//              swing, hook from twisting your wrist (needs the motion sensors)
//     flick    swipe up the pad; speed from how fast, hook from curving the swipe
//     buttons  hold the pad while a power bar fills and empties, let go; pick the hook below
import { SwingDetector, motionSample } from "./motion.js";
import { FlickReader } from "./flick.js";
import { createLaneStrip, boardOf } from "./lane-strip.js";
import { MIN_SPEED, MAX_SPEED } from "../games/strike-night/constants.js";

const METER_PERIOD = 1400; // ms for the power meter to go up and down once
const CURVES = { left: -0.6, straight: 0, right: 0.6 };
const AIM_SEND_GAP = 100; // ms: tell the big screen where we're aiming at most 10 times a second
const NUDGE_DELAY = 320, NUDGE_REPEAT = 70; // ms: holding ◀ or ▶ repeats after a moment

// env: { $, send, bowlMode(), showMsg, t, ordinal, feel(kind), vibrate(ms) }
export function createBowlLayout(env) {
  const { $, t } = env;
  let active = false;
  let myTurn = false;
  let sentAim = null, lastAimSend = 0;
  let curve = "straight";
  let meterStart = 0;
  let pressing = false;
  let pointer = null;
  let thrown = ""; // the speed and hook of the ball we just let go, while it rolls
  const detector = new SwingDetector();
  const flick = new FlickReader();
  const gravity = [0, 0, 0];
  const pad = $("#bowl-pad");
  const trail = pad.querySelector(".flick-trail polyline");
  const padBall = pad.querySelector(".pad-ball");
  const mode = () => env.bowlMode();

  // ---------- Where to bowl from ----------
  const strip = createLaneStrip($("#lane-strip"), {
    onTick: () => env.vibrate(6),
    valueText: (board) => t("boardN", { n: board }),
  });
  const readout = $("#aim-readout");
  const showBoard = () => { readout.textContent = t("boardN", { n: boardOf(strip.aim) }); };
  for (const [id, dir] of [["#aim-left", -1], ["#aim-right", 1]]) {
    const el = $(id);
    let timer = 0;
    const stop = () => { clearTimeout(timer); el.classList.remove("pressed"); };
    const repeat = () => { strip.nudge(dir); timer = setTimeout(repeat, NUDGE_REPEAT); };
    el.addEventListener("pointerdown", (e) => {
      e.preventDefault();
      if (!myTurn) return;
      el.classList.add("pressed");
      strip.nudge(dir);
      timer = setTimeout(repeat, NUDGE_DELAY);
    });
    for (const ev of ["pointerup", "pointercancel", "pointerleave"]) el.addEventListener(ev, stop);
    // Keyboards and switch access press it like a button.
    el.addEventListener("click", (e) => { if (e.detail === 0 && myTurn) strip.nudge(dir); });
  }

  // ---------- Hook (buttons mode) ----------
  for (const r of document.querySelectorAll('input[name="curve"]')) {
    r.addEventListener("change", () => { curve = r.value; strip.setCurve(CURVES[curve]); });
  }

  // ---------- The pad ----------
  pad.addEventListener("pointerdown", (e) => {
    e.preventDefault();
    if (!active || !myTurn || pressing) return;
    try { pad.setPointerCapture(e.pointerId); } catch {} // keeps the swipe when the thumb slides off
    pointer = e.pointerId;
    pressing = true;
    pad.classList.add("pressed");
    const now = performance.now();
    if (mode() === "buttons") meterStart = now;
    else if (mode() === "swing") detector.start(now);
    else {
      const r = pad.getBoundingClientRect();
      flick.start(e.clientX - r.left, e.clientY - r.top, now, r.height);
      pad.querySelector(".flick-trail").setAttribute("viewBox", `0 0 ${r.width} ${r.height}`);
      drawFlick();
    }
  });
  pad.addEventListener("pointermove", (e) => {
    if (!pressing || e.pointerId !== pointer || !flick.active) return;
    const r = pad.getBoundingClientRect();
    // Coalesced events give every point the finger passed through, for an accurate speed and bend.
    const all = e.getCoalescedEvents?.();
    for (const c of all?.length ? all : [e]) flick.move(c.clientX - r.left, c.clientY - r.top, c.timeStamp || performance.now());
    drawFlick();
  });
  const release = (e) => {
    if (!pressing || (e && e.pointerId !== pointer)) return;
    pressing = false;
    pad.classList.remove("pressed");
    const now = performance.now();
    let ball = null;
    if (mode() === "buttons") {
      ball = { speed: Math.max(0.15, meterValue(now)), curve: CURVES[curve] };
    } else if (mode() === "swing") {
      const swing = detector.finish(now);
      if (swing.valid) ball = swing;
      else env.showMsg(t("yourTurn"), t("swingHarder"));
    } else {
      const f = flick.finish(now);
      if (f.valid) ball = f;
      else env.showMsg(t("yourTurn"), t("flickHarder"));
    }
    setPower(0);
    clearFlick();
    if (ball) bowlIt(ball);
  };
  pad.addEventListener("pointerup", release);
  pad.addEventListener("pointercancel", release);
  pad.addEventListener("lostpointercapture", release);

  function bowlIt({ speed, curve: hook }) {
    env.send({ t: "bowl", s: Math.round(speed * 100), c: Math.round(hook * 100) });
    myTurn = false;
    env.feel("bump");
    paint();
    // The release speed (the big screen's ball leaves the hand at exactly this) and which way it hooks.
    const kmh = ((MIN_SPEED + speed * (MAX_SPEED - MIN_SPEED)) * 0.036).toFixed(1);
    const way = Math.abs(hook) < 0.15 ? t("straight") : hook < 0 ? t("hookLeft") : t("hookRight");
    thrown = t("throwInfo", { kmh, hook: way });
    env.showMsg(t("rolling"), thrown);
  }

  // The power meter sweeps up and down while the pad is held (buttons mode).
  const meterValue = (now) => {
    const phase = ((now - meterStart) % METER_PERIOD) / METER_PERIOD;
    return phase < 0.5 ? phase * 2 : 2 - phase * 2;
  };
  const setPower = (v) => pad.style.setProperty("--power", v.toFixed(3));

  // The swipe so far: a fading line behind the finger, and the ball riding under it.
  function drawFlick() {
    const pts = flick.points ?? [];
    trail.setAttribute("points", pts.slice(-40).map((p) => `${p.x.toFixed(0)},${p.y.toFixed(0)}`).join(" "));
    const last = pts.at(-1);
    if (last) padBall.style.transform = `translate(${last.x.toFixed(0)}px, ${last.y.toFixed(0)}px)`;
    pad.classList.toggle("flicking", pts.length > 0);
    setPower(flick.progress());
  }
  function clearFlick() {
    trail.setAttribute("points", "");
    padBall.style.transform = "";
    pad.classList.remove("flicking");
  }

  // Every frame: send the aim when it changed (throttled, and always the last value), and move the
  // live gauges while the pad is held.
  const tick = (now) => {
    if (active && myTurn) {
      const value = Math.round(strip.aim * 100);
      if (value !== sentAim && now - lastAimSend >= AIM_SEND_GAP) {
        env.send({ t: "aim", x: value });
        sentAim = value;
        lastAimSend = now;
        showBoard();
      }
    }
    if (pressing && mode() === "buttons") setPower(meterValue(now));
    else if (pressing && mode() === "swing") setPower(detector.level());
    requestAnimationFrame(tick);
  };
  requestAnimationFrame(tick);

  const TITLES = { swing: ["bowlPadSwingTitle", "bowlPadSwing"], flick: ["bowlPadFlickTitle", "bowlPadFlick"], buttons: ["bowlPadTitle", "bowlPadButtons"] };
  function paint() {
    const m = mode();
    pad.disabled = !myTurn;
    pad.dataset.mode = m;
    strip.setEnabled(myTurn);
    $("#bowl-zone").classList.toggle("my-turn", myTurn);
    $("#curve-pick").classList.toggle("hidden", m !== "buttons");
    strip.setCurve(m === "buttons" ? CURVES[curve] : 0);
    const [title, hint] = TITLES[m];
    pad.querySelector(".bowl-pad-title").textContent = t(title);
    pad.querySelector(".bowl-pad-hint").textContent = t(hint);
    showBoard();
  }

  return {
    name: "bowl",
    settingsLegend: "bowlWith",
    enter() { active = true; paint(); },
    leave() { active = false; pressing = false; clearFlick(); },
    settingsChanged() { pressing = false; setPower(0); clearFlick(); paint(); },
    onMotion(e) {
      if (!detector.active) return;
      detector.add(motionSample(e, gravity));
    },
    // The game part of the host's "you" message (the lobby is handled by play.js).
    onYou(msg) {
      const turnStarted = msg.turn && !myTurn;
      myTurn = !!msg.turn;
      if (turnStarted) {
        strip.set((msg.aim ?? 0) / 100);
        sentAim = Math.round(strip.aim * 100);
        strip.setPins(msg.pins ?? 0x3ff);
        thrown = "";
      }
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
        env.showMsg(t("rolling"), thrown);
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
