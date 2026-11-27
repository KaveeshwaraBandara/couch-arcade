// Measures round-trip time with a ping every 2 seconds. Phones ping the host (the answer comes
// back through the relay); the host and remote screens ping the relay itself.
// Each ping also carries the last result, so whoever answers can show it too.
export class Pinger {
  constructor(send, onChange, every = 2000) {
    this.send = send; // (msg) => boolean
    this.onChange = onChange; // (rtt in ms, or null when answers stopped coming)
    this.every = every;
    this.sent = new Map(); // id -> time sent
    this.id = 0;
    this.rtt = null;
    this.lastPong = 0;
    this.timer = null;
  }

  start() {
    clearInterval(this.timer);
    this.ping();
    this.timer = setInterval(() => this.ping(), this.every);
  }

  ping() {
    const now = performance.now();
    // No answer for a while: say so.
    if (this.lastPong && now - this.lastPong > this.every * 2.5 && this.rtt !== null) {
      this.rtt = null;
      this.onChange?.(null);
    }
    this.sent.set(++this.id, now);
    for (const id of this.sent.keys()) if (id < this.id - 5) this.sent.delete(id);
    this.send({ t: "ping", id: this.id, rtt: this.rtt === null ? undefined : Math.round(this.rtt) });
  }

  pong(id) {
    const at = this.sent.get(id);
    if (at == null) return;
    this.sent.delete(id);
    this.lastPong = performance.now();
    this.rtt = this.lastPong - at;
    this.onChange?.(this.rtt);
  }
}
