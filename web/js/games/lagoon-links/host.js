// Lagoon Links on the big screen: the game, its lobby settings, drawing, sounds, phone feedback,
// keyboard players, and what goes to remote screens and phones.
// The platform (web/js/host.js) handles rooms, players joining, ready-up and the main loop; it
// talks to the game only through the session returned here (see web/js/games/index.js).
import {
  createGame, addPlayer, removePlayer, pickColor, setReady, readyCount, takenColors, startGame, backToLobby,
  stepGame, takeEvents, setAim, setPutt, standings, totals, isPlaying, canPutt, currentHole, scoreName,
} from "./sim/game.js";
import { LinksSnapshotEncoder } from "./sim/snapshot.js";
import { createLinksView } from "./view.js";
import { LinksAudio } from "./render/audio.js";
import { loadLinksSettings, saveLinksSettings } from "./settings.js";
import { serializeGame, restoreGame } from "./resume.js";
import { playerCards, renderHud, renderResults } from "./ui.js";
import {
  HOLES_CHOICES, HOLE_TIME_CHOICES, BOT_CHOICES, BOT_SKILLS, MAX_PLAYERS, MAX_STROKES, KEY_AIM_SPEED, KEY_FINE, METER_PERIOD,
} from "./constants.js";

const SKILL_NAMES = { easy: "Easy", normal: "Normal", hard: "Hard" };
const sorted = (list) => [...list].sort((a, b) => a - b);
const LOBBY_HTML = `
  <div class="race-settings">
    <label>Holes
      <select data-setting="holes">${sorted(HOLES_CHOICES).map((n) => `<option value="${n}">${n === 9 ? "All 9 holes" : `${n} holes`}</option>`).join("")}</select>
    </label>
    <label>Time per hole
      <select data-setting="time">${sorted(HOLE_TIME_CHOICES).map((n) => `<option value="${n}">${n ? `${n} seconds` : "No limit"}</option>`).join("")}</select>
    </label>
    <label>Computer players
      <select data-setting="bots">${sorted(BOT_CHOICES).map((n) => `<option value="${n}">${n === 0 ? "None" : n}</option>`).join("")}</select>
    </label>
    <label>Computer skill
      <select data-setting="skill">${BOT_SKILLS.map((s) => `<option value="${s}">${SKILL_NAMES[s]}</option>`).join("")}</select>
    </label>
  </div>`;
// What each phone hears about straight away (its status changes); everything else waits.
const TELL = new Set(["putt", "stop", "cup", "water", "back", "pipeOut", "pickup", "holed", "intro", "play", "holeOver", "hurry", "penalty"]);

export function createLinksHost(ctx, saved) {
  const game = createGame();
  game.settings = loadLinksSettings();
  if (saved) restoreGame(game, saved);

  // ---------- Lobby settings ----------
  ctx.lobbyEl.innerHTML = LOBBY_HTML;
  for (const select of ctx.lobbyEl.querySelectorAll("[data-setting]")) {
    const key = select.dataset.setting;
    select.value = String(game.settings[key]);
    select.addEventListener("change", () => {
      if (game.phase !== "lobby") return;
      game.settings[key] = key === "skill" ? select.value : Number(select.value);
      saveLinksSettings(game.settings);
      game.rev++;
    });
  }

  // ---------- Drawing and sound ----------
  const audio = new LinksAudio();
  let renderer = null;
  let low = false;
  const ready = createLinksView(ctx.canvas).then((r) => { renderer = r; r.setLow(low); });
  const encoder = new LinksSnapshotEncoder();

  // Phone feedback for each thing that happened, and a fresh status when the phone's own ball
  // changed (it shows whose turn it is to putt: always its own, once the ball has stopped).
  function react(ev) {
    if (ev.kind === "putt") ctx.toPhone(ev.pid, { t: "buzz", k: "bump" });
    else if (ev.kind === "cup") ctx.toPhone(ev.pid, { t: "buzz", k: "lap" });
    else if (ev.kind === "holed" && ev.strokes - ev.par <= -1) ctx.toPhone(ev.pid, { t: "buzz", k: "finish" });
    else if (ev.kind === "water") ctx.toPhone(ev.pid, { t: "buzz", k: "hit" });
    if (!TELL.has(ev.kind)) return;
    if (ev.pid) ctx.tellPlayer(ev.pid);
    else for (const pid of game.order) ctx.tellPlayer(pid);
  }

  // ---------- Keyboard players ----------
  // ← → turn the aim (hold ↓ to turn slowly); hold ↑ while the power swings up and down, let go to putt.
  function keyboard(keys, players) {
    const dt = 1 / 60;
    for (const kp of players) {
      const p = game.players.get(kp.pid);
      if (!p) continue;
      const turn = (keys.has(kp.right) ? 1 : 0) - (keys.has(kp.left) ? 1 : 0);
      if (turn && p.ball && !p.done) setAim(game, kp.pid, p.aim + turn * KEY_AIM_SPEED * (keys.has(kp.down) ? KEY_FINE : 1) * dt);
      const held = keys.has(kp.up) && game.phase === "play" && canPutt(p);
      if (held) {
        p.chargeT = (p.chargeT ?? 0) + dt;
        const phase = (p.chargeT % METER_PERIOD) / METER_PERIOD;
        p.charge = phase < 0.5 ? phase * 2 : 2 - phase * 2;
      } else if (p.charge != null) {
        if (game.phase === "play" && canPutt(p)) setPutt(game, kp.pid, p.aim, Math.max(0.03, p.charge));
        p.charge = null;
        p.chargeT = 0;
      }
    }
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
      if (m.t === "aim" && Number.isFinite(m.a)) setAim(game, pid, m.a / 1000);
      else if (m.t === "putt") {
        // The putt carries the aim the phone showed (milliradians), so it goes exactly where the
        // player lined up, and its power in thousandths. Too late (say the clock ran out)? The
        // phone is told what's happening now instead.
        if (!setPutt(game, pid, Number.isFinite(m.a) ? m.a / 1000 : undefined, (m.p || 0) / 1000)) ctx.tellPlayer(pid);
      } else if (m.t === "pick") {
        if (pickColor(game, pid, m.color)) ctx.lobbyChanged();
        else ctx.tellPlayer(pid);
      } else if (m.t === "ready") {
        if (setReady(game, pid, m.on)) ctx.lobbyChanged();
      }
    },

    keyboard,
    phase: () => game.phase,
    // Phones are told when their own ball changes, not on a clock (it changes a few times a putt).
    playing: () => false,
    readyInfo: (isPhone) => readyCount(game, isPhone),
    canStart: () => [...game.players.values()].some((p) => p.connected && p.kind !== "bot"),
    start: () => startGame(game),
    toLobby: () => backToLobby(game),

    step(dt) {
      stepGame(game, dt);
      const events = takeEvents(game);
      for (const ev of events) react(ev);
      return events;
    },
    timeScale: () => 1,

    frame(dt, events) {
      renderer?.frame(game, dt, events);
      audio.update(game, events, dt);
    },

    // What one phone shows: the hole, its ball (for the map), its strokes and the scorecard so far.
    status(pid) {
      const p = game.players.get(pid);
      if (!p) return null;
      const base = { color: p.color, ready: p.ready, taken: takenColors(game, pid), ph: game.phase, watching: p.watching };
      if (game.phase === "lobby" || !game.order.includes(pid)) return base;
      const hole = currentHole(game);
      const t = totals(game, p);
      const order = standings(game);
      const b = p.ball;
      const score = p.scores[game.index];
      return {
        ...base,
        hole: game.holes[game.index], n: game.index + 1, of: game.holes.length, par: hole.par,
        strokes: p.strokes, left: MAX_STROKES - p.strokes, done: p.done,
        bs: b?.state ?? "rest", x: b ? Math.round(b.x * 1000) : 0, z: b ? Math.round(b.z * 1000) : 0,
        aim: Math.round(p.aim * 1000),
        turn: game.phase === "play" && canPutt(p),
        score: score ?? null, name: score != null ? scoreName(score, hole.par) : "",
        total: t.strokes, toPar: t.toPar,
        place: order.indexOf(p) + 1, of2: order.length,
        time: game.settings.time,
      };
    },

    snapshot: (events, ts) => encoder.encode(game, events, ts),
    forceFull: () => encoder.forceFull(),
    players: () => playerCards(game),
    renderHud: (el) => renderHud(el, game),
    renderResults: (el) => renderResults(el, game),
    labels: {
      eyebrow: "Champion golfer", again: "Play again", start: "Tee off",
      lobbyTitle: "Pick a ball colour on your phone, then tap READY",
      lobbyHint: `Up to ${MAX_PLAYERS} golfers, all putting at once on nine island holes. Aim on the map of the hole on your phone, then pull back and let go (or swing the phone like a putter). Fewest strokes wins. Computer golfers can join in.`,
      keysHint: "Keys 1: ← → aim (hold ↓ to aim finely), hold ↑ and let go to putt. Keys 2: A D aim (S finely), hold W to putt.",
    },
    save: () => serializeGame(game),
    setLowGraphics(on) { low = on; renderer?.setLow(on); },
    isPlaying: () => isPlaying(game),

    destroy() {
      ready.then(() => renderer?.destroy()).catch(() => {});
      audio.close();
      ctx.lobbyEl.innerHTML = "";
      ctx.resultsExtra.innerHTML = "";
    },
  };
}
