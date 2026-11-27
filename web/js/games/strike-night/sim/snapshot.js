// Strike Night snapshots for remote screens (15 a second while one is watching, like Tilt Racers).
// The ball and pins go in every snapshot (they're tiny); the score sheet and line-up only when
// they change, plus a full snapshot once a second so a screen that just joined catches up.
// Pure logic (no DOM), unit-tested in Node.

const FULL_EVERY = 15;
const PIN_STATES = ["up", "falling", "down", "gone"];
const r1 = (v) => Math.round(v * 10) / 10;

export class BowlingSnapshotEncoder {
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
      t: "state", ts, ph: game.phase, turn: game.turn, tf: game.turnFrame, n: game.throws,
      aim: Math.round(game.aim * 100), ch: game.charge === null ? null : Math.round(game.charge * 100),
      rack: game.rack,
      b: game.ball ? [r1(game.ball.x), r1(game.ball.z), game.ball.gutter, game.ball.gone ? 1 : 0, Math.round(game.ball.roll), game.ball.curve] : null,
      pins: game.pins.map((p) => [r1(p.x), r1(p.z), PIN_STATES.indexOf(p.state), Math.round(p.fall * 100), Math.round(p.dir * 100), Math.round(p.wobble * 100)]),
    };
    if (full) m.f = 1;
    if (full || game.rev !== this.sentRev) {
      this.sentRev = game.rev;
      m.r = game.rev;
      m.fr = game.settings.frames;
      m.o = game.order;
      m.l = game.last;
      m.p = [...game.players.values()].map((p) => [p.pid, p.name, p.color, p.kind, p.connected ? 1 : 0, p.watching ? 1 : 0, p.rolls]);
    }
    if (events.length) m.ev = events;
    return m;
  }
}

export class BowlingSnapshotDecoder {
  constructor() {
    this.state = null;
  }

  // Returns the game as of this snapshot (a new object each time), or null before the first full one.
  apply(m) {
    if (!m.f && !this.state) return null;
    const prev = this.state ?? {};
    const s = {
      ...prev,
      phase: m.ph, turn: m.turn, turnFrame: m.tf, throws: m.n,
      aim: m.aim / 100, charge: m.ch === null ? null : m.ch / 100, rack: m.rack,
      ball: m.b ? { x: m.b[0], z: m.b[1], gutter: m.b[2], gone: !!m.b[3], roll: m.b[4], curve: m.b[5] } : null,
      pins: m.pins.map(([x, z, st, fall, dir, wobble], i) => ({ n: i + 1, x, z, state: PIN_STATES[st], fall: fall / 100, dir: dir / 100, wobble: wobble / 100 })),
    };
    if (m.p) {
      s.rev = m.r;
      s.settings = { frames: m.fr };
      s.order = m.o;
      s.last = m.l;
      s.players = new Map(m.p.map(([pid, name, color, kind, connected, watching, rolls]) => [pid, { pid, name, color, kind, connected: !!connected, watching: !!watching, rolls }]));
    }
    this.state = s;
    return s;
  }
}

export const eventsFromSnapshot = (m) => m.ev ?? [];

// Mixes two snapshots for smooth playback: the ball and pins move `k` of the way from a to b
// (k > 1 carries on past b). Everything else comes from a, so nothing shows up early. A new
// throw or a fresh rack isn't blended (pins would slide back into place).
export function blendBowling(a, b, k) {
  const out = { ...a };
  if (a.ball && b.ball && a.throws === b.throws) {
    out.ball = { ...a.ball, x: lerp(a.ball.x, b.ball.x, k), z: lerp(a.ball.z, b.ball.z, k), roll: lerp(a.ball.roll, b.ball.roll, k) };
  }
  if (a.rack === b.rack) {
    out.pins = a.pins.map((p, i) => {
      const q = b.pins[i];
      return { ...p, x: lerp(p.x, q.x, k), z: lerp(p.z, q.z, k), fall: Math.min(1, lerp(p.fall, q.fall, Math.min(1, k))) };
    });
  }
  return out;
}

const lerp = (a, b, k) => a + (b - a) * k;
