// Scribble Rush on the big screen: the game, its lobby settings, drawing, sounds, what each phone
// shows (the pad and the word for the drawer, the hint and a guess box for everyone else), and
// what goes to remote screens.
// The platform (web/js/host.js) handles rooms, players joining, ready-up and the main loop; it
// talks to the game only through the session returned here (see web/js/games/index.js).
import {
  createGame, addPlayer, removePlayer, pickColor, setReady, readyCount, takenColors, startGame, backToLobby,
  stepGame, takeEvents, chooseWord, ink, guess, award, guessers, standings, isPlaying, canStart, roundOf, hintOf,
} from "./sim/game.js";
import { shownWord, letters } from "./sim/match.js";
import { ScribbleSnapshotEncoder, viewOf } from "./sim/snapshot.js";
import { createScribbleView } from "./render/view.js";
import { ScribbleAudio } from "./render/audio.js";
import { loadScribbleSettings, saveScribbleSettings } from "./settings.js";
import { serializeGame, restoreGame } from "./resume.js";
import { playerCards, renderHud, renderResults } from "./ui.js";
import { ROUNDS_CHOICES, DRAW_TIME_CHOICES, PICK_TIME, REVEAL_TIME, LEVEL_FACTOR, MAX_PLAYERS } from "./constants.js";

const sorted = (list) => [...list].sort((a, b) => a - b);
const LOBBY_HTML = `
  <div class="race-settings">
    <label>Rounds
      <select data-setting="rounds">${sorted(ROUNDS_CHOICES).map((n) => `<option value="${n}">${n === 1 ? "1 round" : `${n} rounds`}</option>`).join("")}</select>
    </label>
    <label>Time to draw
      <select data-setting="time">${sorted(DRAW_TIME_CHOICES).map((n) => `<option value="${n}">${n} seconds</option>`).join("")}</select>
    </label>
    <label>Words
      <select data-setting="lang"><option value="en">English</option><option value="si" lang="si">සිංහල (Sinhala)</option></select>
    </label>
    <label>Guesses
      <select data-setting="mode"><option value="type">Typed on phones</option><option value="shout">Shouted out loud</option></select>
    </label>
  </div>`;
const NUMBER_SETTINGS = new Set(["rounds", "time"]);

export function createScribbleHost(ctx, saved) {
  const game = createGame();
  game.settings = loadScribbleSettings();
  if (saved) restoreGame(game, saved);

  // ---------- Lobby settings ----------
  ctx.lobbyEl.innerHTML = LOBBY_HTML;
  for (const select of ctx.lobbyEl.querySelectorAll("[data-setting]")) {
    const key = select.dataset.setting;
    select.value = String(game.settings[key]);
    select.addEventListener("change", () => {
      if (game.phase !== "lobby") return;
      game.settings[key] = NUMBER_SETTINGS.has(key) ? Number(select.value) : select.value;
      saveScribbleSettings(game.settings);
      game.rev++;
    });
  }

  // ---------- Drawing and sound ----------
  const audio = new ScribbleAudio();
  const view = createScribbleView(ctx.canvas);
  const encoder = new ScribbleSnapshotEncoder();

  // Which phones need a fresh status after what happened. A change of phase is left to the
  // platform, which tells every phone then.
  function react(ev, tell) {
    if (ev.kind === "right") {
      ctx.toPhone(ev.pid, { t: "buzz", k: "lap" });
      ctx.toPhone(game.drawer, { t: "buzz", k: "bump" });
      tell.add(ev.pid).add(game.drawer);
    } else if (ev.kind === "close") {
      ctx.toPhone(ev.pid, { t: "buzz", k: "bump" });
      tell.add(ev.pid);
    } else if (ev.kind === "guess" || ev.kind === "inkGap") tell.add(ev.pid);
    else if (ev.kind === "pick") {
      ctx.toPhone(ev.pid, { t: "buzz", k: "boost" }); // your turn to draw
      for (const pid of game.players.keys()) tell.add(pid);
    } else if (ev.kind === "hint") for (const pid of game.players.keys()) tell.add(pid);
  }

  // Seconds left in this phase, for the phones' own clocks (in tenths, so it fits a whole number).
  function tenthsLeft() {
    const total = game.phase === "pick" ? PICK_TIME : game.phase === "draw" ? game.settings.time : game.phase === "reveal" ? REVEAL_TIME : 0;
    return Math.max(0, Math.round((total - game.timer) * 10));
  }

  return {
    state: game,
    ready: Promise.resolve(),
    audio,

    // Keyboard players can't draw, so they sit this game out (they come back for the next one).
    join: (pid, name, kind) => (kind === "keys" ? false : addPlayer(game, pid, name, kind)),
    leave: (pid) => removePlayer(game, pid),
    has: (pid) => game.players.has(pid),
    connected: (pid) => game.players.get(pid)?.connected !== false,

    message(pid, m) {
      if (m.t === "ink") ink(game, pid, m);
      else if (m.t === "guess") {
        // Didn't count (too quick after the last one, or the turn just ended)? The phone hears
        // what's happening now instead.
        if (guess(game, pid, String(m.w ?? "")) == null) ctx.tellPlayer(pid);
      } else if (m.t === "word") {
        if (!chooseWord(game, pid, m.i)) ctx.tellPlayer(pid);
      } else if (m.t === "award") {
        if (!award(game, pid, String(m.pid ?? ""))) ctx.tellPlayer(pid);
      } else if (m.t === "pick") {
        if (pickColor(game, pid, m.color)) ctx.lobbyChanged();
        else ctx.tellPlayer(pid);
      } else if (m.t === "ready") {
        if (setReady(game, pid, m.on)) ctx.lobbyChanged();
      }
    },

    keyboard() {},
    phase: () => game.phase,
    // Phones are told when something changes for them (and keep their own clocks), not on a timer.
    playing: () => false,
    readyInfo: (isPhone) => readyCount(game, isPhone),
    canStart: () => canStart(game),
    start: () => startGame(game),
    toLobby: () => backToLobby(game),

    step(dt) {
      const before = game.phase;
      stepGame(game, dt);
      const events = takeEvents(game);
      const tell = new Set();
      for (const ev of events) react(ev, tell);
      if (game.phase === before) for (const pid of tell) ctx.tellPlayer(pid);
      return events;
    },
    timeScale: () => 1,

    frame(dt, events) {
      view.frame(viewOf(game), dt, events);
      audio.update(game, events, dt);
    },

    // What one phone shows. The drawer gets the words to choose from, then the word; everyone else
    // gets the hint (and the word once they've got it), their last guesses and their points.
    status(pid) {
      const p = game.players.get(pid);
      if (!p) return null;
      const base = { color: p.color, ready: p.ready, taken: takenColors(game, pid), ph: game.phase, watching: p.watching };
      if (game.phase === "lobby") return base;
      const order = standings(game);
      const out = { ...base, score: p.score, place: order.indexOf(p) + 1, of2: order.length, rd: roundOf(game), mode: game.settings.mode };
      if (!isPlaying(game)) return out;
      const drawer = game.players.get(game.drawer);
      const drawing = pid === game.drawer;
      Object.assign(out, { role: drawing ? "draw" : "guess", dn: drawer?.name ?? "", dc: drawer?.color ?? 0, lt: tenthsLeft(), tt: game.settings.time });
      if (game.phase === "pick") {
        if (drawing) out.choices = game.choices.map((c) => ({ w: shownWord(c.word), l: c.level, x: LEVEL_FACTOR[c.level] }));
        return out;
      }
      const who = guessers(game);
      out.lv = game.level;
      out.gc = who.filter((q) => q.got).length;
      out.of = who.length;
      out.pts = p.points;
      if (game.phase === "reveal") {
        out.word = shownWord(game.word);
        out.got = p.got;
        return out;
      }
      if (drawing) {
        out.word = shownWord(game.word);
        // Which drawing this is, the last ink message that arrived, and whether some went missing
        // (then the phone sends its whole drawing again).
        Object.assign(out, { di: game.drawingId, iq: game.inkQ, rs: game.inkGap ? 1 : 0 });
        // Shouting: the drawer taps whoever said it.
        if (game.settings.mode === "shout") out.gs = who.map((q) => [q.pid, q.name, q.color, q.got ? 1 : 0]);
      } else {
        out.hint = hintOf(game);
        out.len = letters(game.word).filter((l) => !l.gap).length;
        out.got = p.got;
        if (p.got) out.word = shownWord(game.word);
        out.tries = p.tries;
      }
      return out;
    },

    snapshot: (events, ts) => encoder.encode(game, events, ts),
    forceFull: () => encoder.forceFull(),
    players: () => playerCards(game),
    renderHud: (el) => renderHud(el, viewOf(game)),
    renderResults: (el) => renderResults(el, viewOf(game)),
    labels: {
      eyebrow: "Top scribbler", again: "Play again", start: "Start drawing",
      lobbyTitle: "Pick a colour on your phone, then tap READY",
      lobbyHint: `2 to ${MAX_PLAYERS} players. Each turn someone draws a word on their phone and it appears here line by line; everyone else races to guess it on theirs (or shouts it out). The sooner you guess, the more you score, and the artist scores for every right guess.`,
      keysHint: "",
      keyboard: false, // nobody can draw with arrow keys
    },
    save: () => serializeGame(game),
    setLowGraphics(on) { view.setLow(on); },
    isPlaying: () => isPlaying(game),

    destroy() {
      view.destroy();
      audio.close();
      ctx.lobbyEl.innerHTML = "";
      ctx.resultsExtra.innerHTML = "";
    },
  };
}
