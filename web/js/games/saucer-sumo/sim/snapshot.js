// Saucer Sumo snapshots for remote screens (15 a second while one is watching). The saucers and
// the tiles go in every snapshot; the line-up and scores only when they change, plus a full
// snapshot once a second so a screen that just joined catches up. Pure logic (no DOM).

const FULL_EVERY = 15;
const c = (v) => Math.round(v * 100); // centimetres
// Flags packed in one number: alive, falling, bracing, dashing.
const flags = (s) => (s.alive ? 1 : 0) | (s.falling ? 2 : 0) | (s.bracing ? 4 : 0) | (s.dashT > 0 ? 8 : 0);

export class SumoSnapshotEncoder {
  constructor() {
    this.count = 0;
    this.sentRev = -1;
  }

  forceFull() {
    this.count = 0;
  }

  encode(game, events, ts) {
    const full = this.count++ % FULL_EVERY === 0;
    const m = {
      t: "state", ts, ph: game.phase, tm: Math.round(game.timer * 100), rt: Math.round(game.roundTime * 100), rd: game.round,
      s: game.saucers.map((s) => [s.pid, c(s.x), c(s.z), c(s.y), Math.round(s.face * 100), flags(s), Math.round(s.braceBar * 100), Math.round(s.dashCd * 10), c(s.vx), c(s.vz)]),
      tl: game.tiles.join(""),
    };
    if (full) m.f = 1;
    if (full || game.rev !== this.sentRev) {
      this.sentRev = game.rev;
      m.r = game.rev;
      m.st = game.settings;
      m.o = game.order;
      m.w = game.roundWinner;
      m.ch = game.champion;
      m.p = [...game.players.values()].map((p) => [p.pid, p.name, p.color, p.kind, p.connected ? 1 : 0, p.watching ? 1 : 0, p.wins, p.kos, p.falls]);
    }
    if (events.length) m.ev = events;
    return m;
  }
}

export class SumoSnapshotDecoder {
  constructor() {
    this.state = null;
  }

  // Returns the game as of this snapshot (a new object each time), or null before the first full one.
  apply(m) {
    if (!m.f && !this.state) return null;
    const prev = this.state ?? {};
    const s = {
      ...prev,
      phase: m.ph, timer: m.tm / 100, roundTime: m.rt / 100, round: m.rd,
      saucers: m.s.map(([pid, x, z, y, face, f, brace, cd, vx, vz]) => ({
        pid, x: x / 100, z: z / 100, y: y / 100, face: face / 100,
        alive: !!(f & 1), falling: !!(f & 2), bracing: !!(f & 4), dashT: f & 8 ? 0.1 : 0,
        braceBar: brace / 100, dashCd: cd / 10, vx: vx / 100, vz: vz / 100,
      })),
      tiles: Uint8Array.from(m.tl, (ch) => ch.charCodeAt(0) - 48),
    };
    if (m.p) {
      s.rev = m.r;
      s.settings = m.st;
      s.order = m.o;
      s.roundWinner = m.w;
      s.champion = m.ch;
      s.players = new Map(m.p.map(([pid, name, color, kind, connected, watching, wins, kos, falls]) =>
        [pid, { pid, name, color, kind, connected: !!connected, watching: !!watching, wins, kos, falls }]));
    }
    this.state = s;
    return s;
  }
}

export const eventsFromSnapshot = (m) => m.ev ?? [];

// Mixes two snapshots for smooth playback: saucers move `k` of the way from a to b (k > 1 carries
// on past b), turning the short way round. Everything else comes from a. A new round isn't
// blended (saucers would slide back to their starting places).
export function blendSumo(a, b, k) {
  if (!a || !b || a.round !== b.round || a.saucers.length !== b.saucers.length) return a;
  const lerp = (x, y) => x + (y - x) * k;
  return {
    ...a,
    saucers: a.saucers.map((s, i) => {
      const t = b.saucers[i];
      if (t.pid !== s.pid) return s;
      const turn = Math.atan2(Math.sin(t.face - s.face), Math.cos(t.face - s.face));
      return { ...s, x: lerp(s.x, t.x), z: lerp(s.z, t.z), y: lerp(s.y, t.y), face: s.face + turn * k };
    }),
  };
}
