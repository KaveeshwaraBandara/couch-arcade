// Lagoon Links snapshots for remote screens (15 a second while one is watching). The balls and
// aims go in every snapshot; the line-up and the scorecard only when they change, plus a full
// snapshot once a second so a screen that just joined catches up. Pure logic (no DOM).

const FULL_EVERY = 15;
const STATES = ["rest", "roll", "cup", "water", "pipe"];
const c = (v) => Math.round(v * 1000); // millimetres of a tile: the ball sits right on the cup's lip

export class LinksSnapshotEncoder {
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
      t: "state", ts, ph: game.phase, tm: Math.round(game.timer * 100), ht: Math.round(game.holeTime * 1000), i: game.index,
      b: game.order.map((pid) => {
        const p = game.players.get(pid);
        const b = p?.ball;
        if (!b) return [pid];
        return [pid, c(b.x), c(b.z), STATES.indexOf(b.state), Math.round(p.aim * 1000), p.strokes, p.done ? 1 : 0];
      }),
    };
    if (full) m.f = 1;
    if (full || game.rev !== this.sentRev) {
      this.sentRev = game.rev;
      m.r = game.rev;
      m.st = game.settings;
      m.o = game.order;
      m.hs = game.holes;
      m.p = [...game.players.values()].map((p) => [p.pid, p.name, p.color, p.kind, p.connected ? 1 : 0, p.watching ? 1 : 0, p.scores]);
    }
    if (events.length) m.ev = events;
    return m;
  }
}

export class LinksSnapshotDecoder {
  constructor() {
    this.state = null;
  }

  // Returns the game as of this snapshot (a new object each time), or null before the first full one.
  apply(m) {
    if (!m.f && !this.state) return null;
    const prev = this.state ?? {};
    const s = { ...prev, phase: m.ph, timer: m.tm / 100, holeTime: m.ht / 1000, index: m.i };
    if (m.p) {
      s.rev = m.r;
      s.settings = m.st;
      s.order = m.o;
      s.holes = m.hs;
      s.players = new Map(m.p.map(([pid, name, color, kind, connected, watching, scores]) =>
        [pid, { pid, name, color, kind, connected: !!connected, watching: !!watching, scores: scores.map((v) => v ?? null) }]));
    } else {
      s.players = new Map([...prev.players].map(([pid, p]) => [pid, { ...p }]));
    }
    for (const [pid, x, z, st, aim, strokes, done] of m.b) {
      const p = s.players.get(pid);
      if (!p) continue;
      if (x === undefined) { p.ball = null; continue; }
      p.ball = { x: x / 1000, z: z / 1000, state: STATES[st] ?? "rest" };
      p.aim = aim / 1000;
      p.strokes = strokes;
      p.done = !!done;
    }
    this.state = s;
    return s;
  }
}

export const eventsFromSnapshot = (m) => m.ev ?? [];

// Mixes two snapshots for smooth playback: rolling balls move `k` of the way from a to b (k > 1
// carries on past b). A ball that changed state (dropped in, came back from the water) jumps.
export function blendLinks(a, b, k) {
  if (!a || !b || a.index !== b.index || a.phase !== b.phase) return a;
  const players = new Map();
  for (const [pid, p] of a.players) {
    const q = b.players.get(pid);
    if (!p.ball || !q?.ball || p.ball.state !== q.ball.state) { players.set(pid, p); continue; }
    const turn = Math.atan2(Math.sin(q.aim - p.aim), Math.cos(q.aim - p.aim));
    players.set(pid, {
      ...p,
      aim: p.aim + turn * Math.min(1, k),
      ball: { ...p.ball, x: p.ball.x + (q.ball.x - p.ball.x) * k, z: p.ball.z + (q.ball.z - p.ball.z) * k },
    });
  }
  return { ...a, players, holeTime: a.holeTime + (b.holeTime - a.holeTime) * k };
}
