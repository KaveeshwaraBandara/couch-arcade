// Decides when the phone sends its controls to the host.
//
// Why these numbers: input should reach the host as soon as it changes (lower lag than a fixed
// timer), but every message counts toward the relay's free daily budget. So we send:
//   - right away when steering moves more than `threshold` (out of ±100), BOOST is pressed, or
//     any button is pressed or let go (GAS, BRAKE, DRIFT, holding BOOST),
//   - but never more than once every `minGap` ms (20 a second),
//   - plus a heartbeat every `heartbeat` ms so the host knows we're still here.
// Holding the phone still with no button changes sends only the heartbeat: 2 messages a second.
export class InputSender {
  constructor(send, { minGap = 50, heartbeat = 500, threshold = 2 } = {}) {
    this.send = send; // (msg) => boolean (false if the socket isn't open)
    this.minGap = minGap;
    this.heartbeat = heartbeat;
    this.threshold = threshold;
    this.steer = 0; // latest steering value, -100..100
    this.boost = false; // a BOOST press waiting to go out
    this.held = false; // is BOOST being held down (drifting)?
    this.pedals = null; // { g, k, d }: gas and brake 0..100, DRIFT held (gamepad layout)
    this.sentHeld = false;
    this.sentPedals = "";
    this.sentSteer = null;
    this.sentAt = -Infinity;
  }

  // New steering value, maybe a BOOST press, whether BOOST is held, and the pedals. Sends now
  // if it should and is allowed to.
  update(steer, now, boost = false, held = this.held, pedals = this.pedals) {
    this.steer = Math.max(-100, Math.min(100, Math.round(steer)));
    if (boost) this.boost = true;
    this.held = held;
    this.pedals = pedals;
    return this.tick(now);
  }

  // Call often (every ~25 ms): sends anything that was held back by the rate limit, and heartbeats.
  tick(now) {
    if (now - this.sentAt < this.minGap) return false;
    const pedals = this.pedals ? `${this.pedals.g}|${this.pedals.k}|${this.pedals.d ? 1 : 0}` : "";
    const changed = this.sentSteer === null || Math.abs(this.steer - this.sentSteer) > this.threshold
      || this.held !== this.sentHeld || pedals !== this.sentPedals;
    if (!changed && !this.boost && now - this.sentAt < this.heartbeat) return false;
    const msg = { t: "in", s: this.steer, b: this.boost, h: this.held };
    if (this.pedals) Object.assign(msg, { g: this.pedals.g, k: this.pedals.k, d: !!this.pedals.d });
    if (!this.send(msg)) return false;
    this.sentSteer = this.steer;
    this.sentHeld = this.held;
    this.sentPedals = pedals;
    this.sentAt = now;
    this.boost = false;
    return true;
  }
}
