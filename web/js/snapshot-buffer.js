// The remote screen's interpolation buffer.
//
// Snapshots arrive about 15 times a second, but never exactly on time (network jitter). Instead
// of drawing each one the moment it lands (jerky), the screen plays the race a little in the
// past — about 100 ms, more if the connection is jittery — and blends smoothly between the two
// snapshots around that moment. If a snapshot is late, it briefly carries cars forward along
// their path (extrapolation) instead of freezing.
//
// Times: each snapshot carries `ts`, the host's clock when it was sent. We estimate the offset
// between the host's clock and ours from the fastest recent deliveries, and aim to play at
//   host time = our time − offset − delay.
// The playback clock itself only ever moves forward: it runs at real speed and drifts toward
// that target by at most 10% faster or slower, so estimates changing never make cars jump.
// Pure logic (no DOM), so it's unit-tested in Node.

const WINDOW = 45; // snapshots (~3 s) used to estimate the clock offset and jitter

export class SnapshotBuffer {
  // blend(a, b, k): the game's way to mix two snapshots (k = 0 → a, 1 → b, > 1 → carry on past b).
  constructor({ minDelay = 70, maxDelay = 300, startDelay = 100, maxExtrapolate = 200, blend = blendCars } = {}) {
    this.blend = blend;
    this.minDelay = minDelay;
    this.maxDelay = maxDelay;
    this.delay = startDelay;
    this.maxExtrapolate = maxExtrapolate;
    this.frames = []; // { ts, race, events, played }
    this.transit = []; // recent (arrival − ts) values
    this.offset = null;
    this.jitter = 0;
    this.lastSample = 0;
    this.playT = null; // the host time being shown
  }

  // Adds a decoded snapshot. `arrival` is our clock (performance.now()) when it arrived.
  push(race, ts, arrival, events = []) {
    const last = this.frames[this.frames.length - 1];
    // The host's clock jumped back a lot (its page was reloaded): start afresh.
    if (last && ts < last.ts - 1000) this.reset();
    else if (last && ts <= last.ts) return; // old or repeated
    this.frames.push({ ts, race, events, played: false });
    if (this.frames.length > 40) this.frames.shift();

    this.transit.push(arrival - ts);
    if (this.transit.length > WINDOW) this.transit.shift();
    this.offset = Math.min(...this.transit); // the fastest delivery ≈ pure travel time
    // Jitter: how much later than the fastest a typical snapshot arrives (90th percentile).
    const extra = this.transit.map((t) => t - this.offset).sort((a, b) => a - b);
    this.jitter = extra[Math.floor(extra.length * 0.9)] ?? 0;
  }

  reset() {
    this.frames = [];
    this.transit = [];
    this.offset = null;
    this.playT = null;
  }

  // The race to draw right now, plus the events whose moment has come.
  // state: "waiting" (nothing yet) | "live" | "late" (extrapolating) | "stalled" (no news for a while)
  sample(now) {
    if (!this.frames.length) return { race: null, events: [], state: "waiting", delay: this.delay };

    // Ease the delay toward what the jitter needs, slowly, so playback speed barely changes.
    const want = Math.max(this.minDelay, Math.min(this.maxDelay, this.jitter * 1.5 + 40));
    const dtMs = this.lastSample ? Math.min(100, now - this.lastSample) : 0;
    this.lastSample = now;
    this.delay += (want - this.delay) * (1 - Math.exp(-dtMs / 2000));

    const target = now - this.offset - this.delay;
    if (this.playT === null || Math.abs(target - this.playT) > 500) {
      this.playT = target; // first frame, or hopelessly off (tab was asleep): jump
    } else {
      this.playT += dtMs;
      const err = target - this.playT;
      this.playT += Math.max(-dtMs * 0.1, Math.min(dtMs * 0.1, err * 0.2));
    }
    const t = this.playT; // host time to show
    const events = [];
    for (const f of this.frames) {
      if (!f.played && f.ts <= t) { f.played = true; events.push(...f.events); }
    }

    const frames = this.frames;
    const newest = frames[frames.length - 1];
    if (t >= newest.ts) {
      // Late: carry on along each car's path for a moment, then hold still right there
      // (not back at the last real position, which would make cars jump backwards).
      const prev = frames[frames.length - 2];
      const ahead = t - newest.ts;
      if (!prev) return { race: newest.race, events, state: "live", delay: this.delay };
      const stalled = ahead > this.maxExtrapolate;
      const k = 1 + Math.min(ahead, this.maxExtrapolate) / (newest.ts - prev.ts);
      return { race: this.blend(prev.race, newest.race, k), events, state: stalled ? "stalled" : "late", delay: this.delay };
    }
    if (t <= frames[0].ts) return { race: frames[0].race, events, state: "live", delay: this.delay };

    let i = frames.length - 2;
    while (i > 0 && frames[i].ts > t) i--;
    const a = frames[i], b = frames[i + 1];
    // Drop snapshots we'll never need again.
    if (i > 2) this.frames.splice(0, i - 2);
    return { race: this.blend(a.race, b.race, (t - a.ts) / (b.ts - a.ts)), events, state: "live", delay: this.delay };
  }
}

// Tilt Racers' blend: a copy of race `a` with each car moved `k` of the way toward its position
// in race `b` (k > 1 extrapolates). Everything else (phase, laps, items…) comes from `a`, so
// nothing shows up before its time.
export function blendCars(a, b, k) {
  const out = { ...a, cars: new Map() };
  for (const [pid, ca] of a.cars) {
    const cb = b.cars.get(pid);
    const c = { ...ca };
    if (cb) {
      c.x = ca.x + (cb.x - ca.x) * k;
      c.y = ca.y + (cb.y - ca.y) * k;
      let da = cb.a - ca.a;
      while (da > Math.PI) da -= Math.PI * 2;
      while (da < -Math.PI) da += Math.PI * 2;
      c.a = ca.a + da * k;
      c.v = ca.v + (cb.v - ca.v) * Math.min(1, k);
    }
    out.cars.set(pid, c);
  }
  return out;
}
