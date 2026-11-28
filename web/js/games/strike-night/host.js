// Strike Night on the big screen: the game, its lobby setting (game length), drawing, sounds,
// phone feedback, keyboard bowling, and what goes to remote screens and phones.
// The platform (web/js/host.js) handles rooms, players joining, ready-up and the main loop; it
// talks to the game only through the session returned here (see web/js/games/index.js).
import {
  createGame, addPlayer, removePlayer, pickColor, setReady, readyCount, takenColors, startGame, backToLobby,
  stepGame, takeEvents, setAim, bowl, currentBowler, standings, attachPhysics,
} from "./sim/game.js";
import { createLanePhysics } from "./sim/lane-physics.js";
import { BowlingSnapshotEncoder } from "./sim/snapshot.js";
import { nextBall, totalScore } from "./scoring.js";
import { createBowlingView } from "./view.js";
import { BowlingAudio } from "./render/audio.js";
import { loadBowlingSettings, saveBowlingSettings } from "./settings.js";
import { serializeGame, restoreGame } from "./resume.js";
import { playerCards, renderHud, renderResults } from "./ui.js";
import { FRAME_CHOICES, MIN_THROW, KEY_AIM_SPEED, KEY_METER_PERIOD, KEY_CURVE, MAX_BOWLERS, SLOW_MO, SLOW_MO_TIME } from "./constants.js";

const LOBBY_HTML = `
  <div class="race-settings">
    <label>Game length
      <select data-setting="frames">${FRAME_CHOICES.map((n) => `<option value="${n}">${n} frames${n < 10 ? " (quick)" : ""}</option>`).join("")}</select>
    </label>
  </div>`;

export function createBowlingHost(ctx, saved) {
  const game = createGame();
  game.settings = loadBowlingSettings();
  if (saved) restoreGame(game, saved);

  // ---------- Lobby: game length ----------
  ctx.lobbyEl.innerHTML = LOBBY_HTML;
  const framesSelect = ctx.lobbyEl.querySelector("[data-setting='frames']");
  framesSelect.value = String(game.settings.frames);
  framesSelect.addEventListener("change", () => {
    if (game.phase !== "lobby") return;
    game.settings.frames = Number(framesSelect.value);
    saveBowlingSettings(game.settings);
    game.rev++;
  });

  // ---------- Physics, drawing and sound ----------
  // The physics engine (Rapier, about 2 MB) is only fetched when bowling, and only by the host.
  const physics = import("@dimforge/rapier3d-compat").then(async ({ default: RAPIER }) => {
    await RAPIER.init({});
    attachPhysics(game, createLanePhysics(RAPIER));
  });
  const audio = new BowlingAudio();
  let renderer = null;
  let low = false;
  let slowLeft = 0; // real seconds of slow motion left (the ball meeting a full rack)
  const ready = Promise.all([createBowlingView(ctx.canvas).then((r) => { renderer = r; r.setLow(low); }), physics]);
  const encoder = new BowlingSnapshotEncoder();

  // Phone feedback for each thing that happened.
  function react(ev) {
    if (ev.kind === "impact" && game.fullRack) slowLeft = SLOW_MO_TIME;
    if (ev.kind === "turn") ctx.toPhone(ev.pid, { t: "buzz", k: "lap" }); // your turn!
    else if (ev.kind === "result") ctx.toPhone(ev.pid, { t: "buzz", k: ev.mark === "X" ? "finish" : ev.mark === "/" ? "lap" : ev.pins === 0 ? "hit" : "bump" });
  }

  // ---------- Keyboard bowling ----------
  // ← → aim; hold ↑ to fill the power meter and let go to bowl; hold ← or → as you let go to curve.
  const keyState = { charging: false, upHeld: false, start: 0, last: performance.now() };
  const meter = (now) => {
    const phase = (((now - keyState.start) / 1000) % KEY_METER_PERIOD) / KEY_METER_PERIOD;
    return phase < 0.5 ? phase * 2 : 2 - phase * 2;
  };
  function keyboard(keys, players) {
    const now = performance.now();
    const dt = Math.min(0.1, (now - keyState.last) / 1000);
    keyState.last = now;
    const bowler = currentBowler(game);
    const kp = players.find((p) => p.pid === bowler?.pid);
    const canBowl = kp && (game.phase === "intro" || game.phase === "aim");
    const up = !!kp && keys.has(kp.up);
    if (!canBowl) {
      keyState.charging = false;
      if (game.charge !== null) game.charge = null;
      keyState.upHeld = up;
      return;
    }
    const left = keys.has(kp.left), right = keys.has(kp.right);
    if (keyState.charging) {
      game.charge = meter(now);
      if (!up) {
        keyState.charging = false;
        bowl(game, kp.pid, { speed: Math.max(MIN_THROW, game.charge), curve: right ? KEY_CURVE : left ? -KEY_CURVE : 0 });
      }
    } else if (up && !keyState.upHeld) {
      keyState.charging = true; // a fresh press (not ↑ still held from the last ball)
      keyState.start = now;
      game.charge = 0;
    } else if (left !== right) {
      setAim(game, kp.pid, game.aim + (right ? 1 : -1) * KEY_AIM_SPEED * dt);
    }
    keyState.upHeld = up;
  }

  return {
    state: game,
    ready,
    audio,

    join: (pid, name, kind) => addPlayer(game, pid, name, kind),
    leave: (pid) => removePlayer(game, pid),
    has: (pid) => game.players.has(pid),
    connected: (pid) => game.players.get(pid)?.connected !== false,

    message(pid, m) {
      if (m.t === "aim") setAim(game, pid, m.x / 100);
      else if (m.t === "bowl") bowl(game, pid, { speed: m.s / 100, curve: m.c / 100 });
      else if (m.t === "pick") {
        // The host decides: a refused pick still gets an answer, so the phone shows the real colour.
        if (pickColor(game, pid, m.color)) ctx.lobbyChanged();
        else ctx.tellPlayer(pid);
      } else if (m.t === "ready") {
        if (setReady(game, pid, m.on)) ctx.lobbyChanged();
      }
    },

    keyboard,
    phase: () => game.phase,
    // Phones are told on every phase change, which is whenever their screen changes, so they
    // don't need the twice-a-second updates a race does.
    playing: () => false,
    readyInfo: (isPhone) => readyCount(game, isPhone),
    canStart: () => [...game.players.values()].some((p) => p.connected),
    start: () => startGame(game),
    toLobby: () => backToLobby(game),

    step(dt) {
      stepGame(game, dt);
      const events = takeEvents(game);
      for (const ev of events) react(ev);
      return events;
    },
    timeScale: () => (slowLeft > 0 ? SLOW_MO : 1),

    frame(dt, events) {
      slowLeft = Math.max(0, slowLeft - dt);
      renderer?.frame(game, dt, events);
      audio.update(game, events);
    },

    // What one phone shows: whose turn it is, its own frame and score, and its lobby colour.
    status(pid) {
      const p = game.players.get(pid);
      if (!p) return null;
      const bowler = currentBowler(game);
      const nb = nextBall(p.rolls, game.settings.frames);
      const order = standings(game);
      const mine = bowler?.pid === pid;
      return {
        color: p.color, ready: p.ready, taken: takenColors(game, pid),
        ph: game.phase,
        turn: mine && (game.phase === "intro" || game.phase === "aim"),
        aim: Math.round(p.aim * 100),
        // Which pins are standing (bit 0 = pin 1), for the little lane on the bowler's phone.
        pins: mine ? game.pins.reduce((m, pin, i) => (pin.state === "up" ? m | (1 << i) : m), 0) : undefined,
        frame: nb.frame, ball: nb.ball,
        total: totalScore(p.rolls, game.settings.frames),
        rolling: game.phase === "rolling",
        mine,
        bowler: bowler && !mine ? bowler.name : null,
        last: mine && game.phase === "score" ? game.last : null,
        place: order.indexOf(p) + 1, of: order.length,
        watching: p.watching,
      };
    },

    snapshot: (events, ts) => encoder.encode(game, events, ts),
    forceFull: () => encoder.forceFull(),
    players: () => playerCards(game),
    renderHud: (el) => renderHud(el, game),
    renderResults: (el) => renderResults(el, game),
    labels: {
      eyebrow: "Game over", again: "Play again", start: "Start bowling",
      lobbyTitle: "Pick a colour on your phone, then tap READY",
      lobbyHint: `1 to ${MAX_BOWLERS} bowlers take turns. On your phone, drag the little lane to line up, then hold the pad, swing your arm like bowling and let go (twist your wrist to curve it). No motion sensor? Flick up the pad instead.`,
      keysHint: "Keys 1: ← → to aim, hold ↑ and let go to bowl (hold ← or → as you let go to curve). Keys 2: A D, W.",
    },
    save: () => serializeGame(game),
    setLowGraphics(on) { low = on; renderer?.setLow(on); },

    destroy() {
      ready.then(() => renderer?.destroy()).catch(() => {});
      physics.then(() => game.phys?.free()).catch(() => {});
      audio.close();
      ctx.lobbyEl.innerHTML = "";
      ctx.resultsExtra.innerHTML = "";
    },
  };
}
