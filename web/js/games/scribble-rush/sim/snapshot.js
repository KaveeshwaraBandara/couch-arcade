// Scribble Rush snapshots for remote screens (15 a second while one is watching). Each carries
// the new ink since the last one; the line-up, scores, hint and guesses only when they change, plus
// a full snapshot once a second so a screen that just joined catches up. The word itself is only
// sent once it's been revealed: remote screens are watched by guessers too. Pure logic (no DOM).
import { InkSender, InkReceiver } from "./ink.js";
import { hintOf, roundOf } from "./game.js";
import { shownWord } from "./match.js";

const FULL_EVERY = 15;
const FEED_SENT = 12; // the big screen shows fewer than this

export class ScribbleSnapshotEncoder {
  constructor() {
    this.count = 0;
    this.sentRev = -1;
    this.ink = new InkSender();
    this.sentGallery = -1;
  }

  forceFull() {
    this.count = 0;
    this.ink.reset();
    this.sentGallery = -1;
  }

  encode(game, events, ts) {
    const full = this.count++ % FULL_EVERY === 0;
    const m = { t: "state", ts, ph: game.phase, tm: Math.round(game.timer * 100), dr: game.drawer, di: game.drawingId };
    const ink = this.ink.take(game.drawing, game.drawingId);
    if (ink) m.k = ink;
    if (full || game.rev !== this.sentRev) {
      this.sentRev = game.rev;
      m.r = game.rev;
      m.st = game.settings;
      m.o = game.order;
      m.rd = roundOf(game);
      m.lv = game.level;
      m.h = game.phase === "draw" ? hintOf(game) : [];
      m.w = game.phase === "reveal" && game.word ? shownWord(game.word) : "";
      m.fd = game.feed.slice(-FEED_SENT);
      m.p = [...game.players.values()].map((p) => [p.pid, p.name, p.color, p.kind, p.connected ? 1 : 0, p.watching ? 1 : 0, p.score, p.got ? 1 : 0, p.points]);
    }
    if (game.phase === "results" && game.gallery.length !== this.sentGallery) {
      this.sentGallery = game.gallery.length;
      m.gl = game.gallery; // not "g": the platform puts the game's id there
    }
    if (full) m.f = 1;
    if (events.length) m.ev = events;
    return m;
  }
}

export class ScribbleSnapshotDecoder {
  constructor() {
    this.state = null;
    this.ink = new InkReceiver();
  }

  // Returns the game as of this snapshot (a new object each time), or null before the first full one.
  apply(m) {
    if (!m.f && !this.state) return null;
    this.ink.apply(m.k);
    const prev = this.state ?? { gallery: [] };
    const s = { ...prev, phase: m.ph, timer: m.tm / 100, drawer: m.dr, drawingId: m.di, drawing: this.ink.drawing };
    if (m.p) {
      Object.assign(s, { rev: m.r, settings: m.st, order: m.o, round: m.rd, level: m.lv, hint: m.h, revealed: m.w, feed: m.fd });
      s.players = new Map(m.p.map(([pid, name, color, kind, connected, watching, score, got, points]) =>
        [pid, { pid, name, color, kind, connected: !!connected, watching: !!watching, score, got: !!got, points }]));
    }
    if (m.gl) s.gallery = m.gl;
    this.state = s;
    return s;
  }
}

export const eventsFromSnapshot = (m) => m.ev ?? [];

// Nothing moves between snapshots that needs smoothing: the newer one is the picture.
export const blendScribble = (a, b) => b ?? a;

// The same view of the host's own game, so the big screen and remote screens draw from one shape.
export function viewOf(game) {
  return {
    phase: game.phase, timer: game.timer, drawer: game.drawer, drawingId: game.drawingId, drawing: game.drawing,
    settings: game.settings, order: game.order, round: roundOf(game), level: game.level,
    hint: game.phase === "draw" ? hintOf(game) : [], revealed: game.phase === "reveal" && game.word ? shownWord(game.word) : "",
    feed: game.feed, players: game.players, gallery: game.gallery, rev: game.rev,
  };
}

