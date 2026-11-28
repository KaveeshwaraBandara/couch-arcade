// Saucer Sumo on the big screen: the game, its lobby settings, drawing, sounds, phone feedback,
// keyboard players, and what goes to remote screens and phones.
// The platform (web/js/host.js) handles rooms, players joining, ready-up and the main loop; it
// talks to the game only through the session returned here (see web/js/games/index.js).
import {
  createGame, addPlayer, removePlayer, pickColor, setReady, readyCount, takenColors, startGame, backToLobby,
  stepGame, takeEvents, setInput, standings, saucerOf, isPlaying,
} from "./sim/game.js";
import { SumoSnapshotEncoder } from "./sim/snapshot.js";
import { createSumoView } from "./view.js";
import { SumoAudio } from "./render/audio.js";
import { loadSumoSettings, saveSumoSettings } from "./settings.js";
import { serializeGame, restoreGame } from "./resume.js";
import { playerCards, renderHud, renderResults } from "./ui.js";
import { WINS_CHOICES, BOT_CHOICES, BOT_SKILLS, KEY_EXTRA, MAX_SAUCERS } from "./constants.js";

const SKILL_NAMES = { easy: "Easy", normal: "Normal", hard: "Hard" };
const LOBBY_HTML = `
  <div class="race-settings">
    <label>Rounds to win
      <select data-setting="wins">${[...WINS_CHOICES].sort((a, b) => a - b).map((n) => `<option value="${n}">First to ${n}</option>`).join("")}</select>
    </label>
    <label>Computer players
      <select data-setting="bots">${[...BOT_CHOICES].sort((a, b) => a - b).map((n) => `<option value="${n}">${n === 0 ? "None" : n}</option>`).join("")}</select>
    </label>
    <label>Computer skill
      <select data-setting="skill">${BOT_SKILLS.map((s) => `<option value="${s}">${SKILL_NAMES[s]}</option>`).join("")}</select>
    </label>
  </div>`;
const BUZZ_GAP = 0.3; // seconds: at most about three bump buzzes a second per phone
const SLOW_MO = 0.35, SLOW_MO_TIME = 0.9; // the last knock-out of a round, in slow motion

export function createSumoHost(ctx, saved) {
  const game = createGame();
  game.settings = loadSumoSettings();
  if (saved) restoreGame(game, saved);

  // ---------- Lobby settings ----------
  ctx.lobbyEl.innerHTML = LOBBY_HTML;
  for (const select of ctx.lobbyEl.querySelectorAll("[data-setting]")) {
    const key = select.dataset.setting;
    select.value = String(game.settings[key]);
    select.addEventListener("change", () => {
      if (game.phase !== "lobby") return;
      game.settings[key] = key === "skill" ? select.value : Number(select.value);
      saveSumoSettings(game.settings);
      game.rev++;
    });
  }

  // ---------- Drawing and sound ----------
  const audio = new SumoAudio();
  let renderer = null;
  let low = false;
  let slowLeft = 0;
  const ready = createSumoView(ctx.canvas).then((r) => { renderer = r; r.setLow(low); });
  const encoder = new SumoSnapshotEncoder();
  const lastBuzz = new Map();

  // Phone feedback for each thing that happened.
  function buzz(pid, k, gap = 0) {
    const now = performance.now() / 1000;
    if (gap && now - (lastBuzz.get(pid) ?? -1) < gap) return;
    lastBuzz.set(pid, now);
    ctx.toPhone(pid, { t: "buzz", k });
  }
  function react(ev) {
    if (ev.kind === "bump") { buzz(ev.a, "bump", BUZZ_GAP); buzz(ev.b, "bump", BUZZ_GAP); }
    else if (ev.kind === "dash") buzz(ev.pid, "boost");
    else if (ev.kind === "fall") {
      buzz(ev.pid, "hit");
      ctx.tellPlayer(ev.pid);
      // The last one off the arena falls in slow motion.
      if (game.saucers.filter((s) => s.alive && !s.falling).length <= 1) slowLeft = SLOW_MO_TIME;
    } else if (ev.kind === "out" && ev.by) { buzz(ev.by, "item"); ctx.tellPlayer(ev.by); }
    else if (ev.kind === "roundOver") { if (ev.pid) buzz(ev.pid, "lap"); for (const pid of game.order) ctx.tellPlayer(pid); }
    else if (ev.kind === "gameOver") buzz(ev.pid, "finish");
    else if (ev.kind === "go") for (const pid of game.order) ctx.tellPlayer(pid);
  }

  // ---------- Keyboard players ----------
  // Arrows (or WASD) drive; right Shift or / (left Shift or Q) dashes; . (E) braces.
  const dashHeld = new Map();
  function keyboard(keys, players) {
    for (const kp of players) {
      const extra = KEY_EXTRA[kp.pid] ?? { dash: [], brace: [] };
      const x = (keys.has(kp.right) ? 1 : 0) - (keys.has(kp.left) ? 1 : 0);
      const y = (keys.has(kp.up) ? 1 : 0) - (keys.has(kp.down) ? 1 : 0);
      const dash = extra.dash.some((k) => keys.has(k));
      const press = dash && !dashHeld.get(kp.pid); // only the moment the key goes down
      dashHeld.set(kp.pid, dash);
      const len = Math.hypot(x, y) || 1;
      setInput(game, kp.pid, { x: x / len, y: y / len, dash: press, brace: extra.brace.some((k) => keys.has(k)) });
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
      if (m.t === "in") setInput(game, pid, { x: (m.x || 0) / 100, y: (m.y || 0) / 100, dash: !!m.d, brace: !!m.b });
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
    // While a round is on, each phone shows whether it's still in and the score: twice a second.
    playing: () => isPlaying(game),
    // The music gets tenser as the arena crumbles and fewer saucers are left.
    intensity: () => {
      if (game.phase !== "fight") return 0.3;
      const left = game.saucers.filter((s) => s.alive).length;
      return left <= 2 || game.tiles.some((t) => t === 2) ? 1 : 0.5;
    },
    readyInfo: (isPhone) => readyCount(game, isPhone),
    // Two saucers make a fight: two people, or someone and a computer player.
    canStart: () => {
      const people = [...game.players.values()].filter((p) => p.connected && p.kind !== "bot").length;
      return people > 0 && people + game.settings.bots >= 2;
    },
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

    // What one phone shows: in or out, round wins, and the lobby colour.
    status(pid) {
      const p = game.players.get(pid);
      if (!p) return null;
      const s = saucerOf(game, pid);
      const order = standings(game);
      const winner = game.players.get(game.roundWinner);
      return {
        color: p.color, ready: p.ready, taken: takenColors(game, pid),
        ph: game.phase, round: game.round, need: game.settings.wins,
        wins: p.wins, kos: p.kos,
        alive: !!s && s.alive && !s.falling,
        inGame: !!s,
        winner: game.phase === "roundOver" ? (winner ? winner.name : "") : null,
        me: game.roundWinner === pid,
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
      eyebrow: "Champion", again: "Play again", start: "Start the fight",
      lobbyTitle: "Pick a colour on your phone, then tap READY",
      lobbyHint: `Up to ${MAX_SAUCERS} saucers on a floating arena. Drive with the stick on your phone, tap DASH to ram, hold BRACE to stand firm. Push everyone off the edge; the last saucer left wins the round. Computer players fill in.`,
      keysHint: "Keys 1: arrows to drive, right Shift (or /) to dash, . to brace. Keys 2: WASD, Q to dash, E to brace.",
    },
    save: () => serializeGame(game),
    setLowGraphics(on) { low = on; renderer?.setLow(on); },

    destroy() {
      ready.then(() => renderer?.destroy()).catch(() => {});
      audio.close();
      ctx.lobbyEl.innerHTML = "";
      ctx.resultsExtra.innerHTML = "";
    },
  };
}
