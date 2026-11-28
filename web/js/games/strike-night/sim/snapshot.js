// Strike Night snapshots for remote screens (15 a second while one is watching, like Tilt Racers).
// The ball and pins go in every snapshot (where each one is and which way it's turned); the score
// sheet and line-up only when they change, plus a full snapshot once a second so a screen that
// just joined catches up. Pure logic (no DOM), unit-tested in Node.

const FULL_EVERY = 15;
const PIN_STATES = ["up", "down", "gone"];
const r1 = (v) => Math.round(v * 10) / 10; // positions to a millimetre
const qi = (q) => q.map((v) => Math.round(v * 1000)); // rotations to a thousandth
const qf = (q) => q.map((v) => v / 1000);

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
    const b = game.ball;
    const m = {
      t: "state", ts, ph: game.phase, turn: game.turn, tf: game.turnFrame, n: game.throws,
      aim: Math.round(game.aim * 100), ch: game.charge === null ? null : Math.round(game.charge * 100),
      rack: game.rack,
      b: b ? [r1(b.x), r1(b.y), r1(b.z), ...qi(b.q), b.gutter, b.gone ? 1 : 0, Math.round(b.curve * 100), Math.round(b.speed)] : null,
      pins: game.pins.map((p) => [r1(p.x), r1(p.y), r1(p.z), ...qi(p.q), PIN_STATES.indexOf(p.state)]),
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
    const b = m.b;
    const s = {
      ...prev,
      phase: m.ph, turn: m.turn, turnFrame: m.tf, throws: m.n,
      aim: m.aim / 100, charge: m.ch === null ? null : m.ch / 100, rack: m.rack,
      ball: b ? { x: b[0], y: b[1], z: b[2], q: qf(b.slice(3, 7)), gutter: b[7], gone: !!b[8], curve: b[9] / 100, speed: b[10] } : null,
      pins: m.pins.map((p, i) => ({ n: i + 1, x: p[0], y: p[1], z: p[2], q: qf(p.slice(3, 7)), state: PIN_STATES[p[7]] })),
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

// Mixes two snapshots for smooth playback: the ball and pins move and turn `k` of the way from a
// to b (k > 1 carries on past b). Everything else comes from a, so nothing shows up early. A new
// throw or a fresh rack isn't blended (pins would slide back into place).
export function blendBowling(a, b, k) {
  const out = { ...a };
  if (a.ball && b.ball && a.throws === b.throws) {
    out.ball = { ...a.ball, x: lerp(a.ball.x, b.ball.x, k), y: lerp(a.ball.y, b.ball.y, k), z: lerp(a.ball.z, b.ball.z, k), q: nlerp(a.ball.q, b.ball.q, Math.min(1, k)) };
  }
  if (a.rack === b.rack && a.throws === b.throws) {
    out.pins = a.pins.map((p, i) => {
      const q = b.pins[i];
      if (p.state === "gone" || q.state === "gone") return p;
      return { ...p, x: lerp(p.x, q.x, k), y: lerp(p.y, q.y, k), z: lerp(p.z, q.z, k), q: nlerp(p.q, q.q, Math.min(1, k)) };
    });
  }
  return out;
}

const lerp = (a, b, k) => a + (b - a) * k;

// Turning part way from one rotation to another (normalised linear blend: plenty for 1/15 s steps).
export function nlerp(a, b, k) {
  const dot = a[0] * b[0] + a[1] * b[1] + a[2] * b[2] + a[3] * b[3];
  const s = dot < 0 ? -1 : 1; // the short way round
  const q = a.map((v, i) => v + (s * b[i] - v) * k);
  const len = Math.hypot(...q) || 1;
  return q.map((v) => v / len);
}
