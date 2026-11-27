// Background music, composed live in code with the Web Audio API (no music files, so nothing to
// license). A small synthwave band: drums, a bass line, warm chord pads and an arpeggio lead.
//
//   "lounge"  the lobby and results: slower, softer, no snare
//   "drive"   while playing: four-on-the-floor, rolling bass, a lead that comes in on the last lap
//
// The song moves through two chord progressions so it doesn't loop every few seconds, and the
// lead's melody is picked from the chord's notes each section. Mood changes land on the next bar.

const NOTE = (n) => 440 * 2 ** ((n - 69) / 12); // MIDI note number → frequency
// Chords as MIDI notes (A minor): Am, F, C, G and F, G, Em, Am.
const PROGRESSIONS = [
  [[57, 60, 64], [53, 57, 60], [48, 52, 55], [55, 59, 62]],
  [[53, 57, 60], [55, 59, 62], [52, 55, 59], [57, 60, 64]],
];
const MOODS = {
  lounge: { bpm: 96, kick: [0, 8], snare: [], hat: 2, hatGain: 0.03, bass: "pulse", arp: 0.5, lead: false, padGain: 0.07, cutoff: 1400 },
  drive: { bpm: 126, kick: [0, 4, 8, 12], snare: [4, 12], hat: 1, hatGain: 0.035, bass: "roll", arp: 1, lead: true, padGain: 0.05, cutoff: 2600 },
};
const LOOKAHEAD = 0.15; // seconds of music scheduled ahead (smooth even if a frame is slow)

export class Music {
  constructor() {
    this.ctx = null;
    this.enabled = true;
    this.mood = "lounge";
    this.nextMood = "lounge";
    this.intensity = 0; // 0..1: 1 adds the lead line and opens the filter (final lap)
    this.step = 0; // 16th notes since the start
    this.bar = 0;
    this.nextTime = 0;
    this.timer = null;
    this.melody = [];
  }

  // Browsers only allow sound after a click or key press: call this from one.
  unlock() {
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      const ctx = (this.ctx = new AC());
      this.master = ctx.createGain();
      this.master.gain.value = this.enabled ? 0.32 : 0;
      const comp = ctx.createDynamicsCompressor();
      comp.threshold.value = -18;
      comp.ratio.value = 4;
      this.master.connect(comp).connect(ctx.destination);
      // A filter over the whole band: closed for the lounge, open when racing.
      this.tone = ctx.createBiquadFilter();
      this.tone.type = "lowpass";
      this.tone.frequency.value = 1400;
      this.tone.connect(this.master);
      // An echo for the lead and arpeggio.
      this.delay = ctx.createDelay(1);
      this.delay.delayTime.value = (60 / 126) * 0.75;
      const fb = ctx.createGain();
      fb.gain.value = 0.32;
      this.delay.connect(fb).connect(this.delay);
      this.delay.connect(this.tone);
      this.noise = noiseBuffer(ctx);
      this.nextTime = ctx.currentTime + 0.1;
      this.newSection();
      this.timer = setInterval(() => this.schedule(), 25);
    }
    if (this.ctx.state === "suspended") this.ctx.resume().catch(() => {});
  }

  setEnabled(on) {
    this.enabled = on;
    if (this.master) this.master.gain.setTargetAtTime(on ? 0.32 : 0, this.ctx.currentTime, 0.3);
  }

  // "lounge" or "drive", and how intense (0..1). Changes start on the next bar.
  setMood(mood, intensity = 0) {
    if (MOODS[mood]) this.nextMood = mood;
    this.intensity = Math.max(0, Math.min(1, intensity));
  }

  close() {
    clearInterval(this.timer);
    this.ctx?.close().catch(() => {});
    this.ctx = null;
  }

  // Each 8-bar section picks a progression and a fresh lead melody from the chord notes.
  newSection() {
    const sec = Math.floor(this.bar / 8);
    this.chords = PROGRESSIONS[sec % 2];
    let seed = sec * 7919 + 17;
    const rnd = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    this.melody = Array.from({ length: 16 }, (_, i) => (i % 4 === 3 && rnd() < 0.5 ? null : Math.floor(rnd() * 3) + (rnd() < 0.3 ? 3 : 0)));
  }

  schedule() {
    if (!this.ctx || this.ctx.state !== "running") return;
    while (this.nextTime < this.ctx.currentTime + LOOKAHEAD) {
      this.playStep(this.step % 16, this.nextTime);
      const m = MOODS[this.mood];
      this.nextTime += 60 / m.bpm / 4;
      this.step++;
      if (this.step % 16 === 0) {
        this.bar++;
        this.mood = this.nextMood;
        if (this.bar % 8 === 0) this.newSection();
        const mm = MOODS[this.mood];
        this.tone.frequency.setTargetAtTime(mm.cutoff + this.intensity * 3000, this.nextTime, 0.8);
        this.delay.delayTime.setTargetAtTime((60 / mm.bpm) * 0.75, this.nextTime, 0.1);
      }
    }
  }

  playStep(s, t) {
    const m = MOODS[this.mood];
    const chord = this.chords[this.bar % 4];
    if (m.kick.includes(s)) this.kick(t);
    if (m.snare.includes(s)) this.snare(t);
    if (s % m.hat === 0) this.hat(t, s % 4 === 2 ? m.hatGain * 1.6 : m.hatGain);
    // Bass: on the beat in the lounge; a rolling 16th line (root, root, octave…) when driving.
    const root = chord[0] - 24;
    if (m.bass === "pulse" ? s % 8 === 0 : s % 2 === 0 || s % 4 === 3) this.bass(t, NOTE(m.bass === "roll" && s % 4 === 2 ? root + 12 : root), m.bass === "pulse" ? 0.5 : 0.11);
    if (s === 0) this.pad(t, chord, (60 / m.bpm) * 4, m.padGain);
    // Arpeggio up and down the chord, an octave up.
    const arpEvery = m.arp === 1 ? 2 : 4;
    if (s % arpEvery === 0) {
      const order = [0, 1, 2, 1];
      this.pluck(t, NOTE(chord[order[(s / arpEvery) % 4]] + 12), 0.035, "triangle", 0.25);
    }
    // Lead: only when racing hard (the final lap).
    if (m.lead && this.intensity > 0.5 && s % 2 === 0) {
      const k = this.melody[(s / 2 + (this.bar % 2) * 8) % 16];
      if (k != null) this.pluck(t, NOTE(chord[k % 3] + 24 + (k >= 3 ? 12 : 0)), 0.03, "square", 0.18, true);
    }
  }

  // ---------- Instruments ----------
  env(t, peak, attack, decay, dest = this.tone) {
    const g = this.ctx.createGain();
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(peak, t + attack);
    g.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
    g.connect(dest);
    return g;
  }

  kick(t) {
    const o = this.ctx.createOscillator();
    o.frequency.setValueAtTime(140, t);
    o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    o.connect(this.env(t, 0.55, 0.003, 0.28, this.master));
    o.start(t);
    o.stop(t + 0.35);
  }

  snare(t) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = "bandpass";
    f.frequency.value = 1900;
    n.connect(f).connect(this.env(t, 0.22, 0.002, 0.16));
    n.start(t);
    n.stop(t + 0.2);
    const o = this.ctx.createOscillator();
    o.frequency.value = 190;
    o.connect(this.env(t, 0.12, 0.002, 0.08));
    o.start(t);
    o.stop(t + 0.12);
  }

  hat(t, gain) {
    const n = this.ctx.createBufferSource();
    n.buffer = this.noise;
    const f = this.ctx.createBiquadFilter();
    f.type = "highpass";
    f.frequency.value = 7500;
    n.connect(f).connect(this.env(t, gain, 0.001, 0.04, this.master));
    n.start(t);
    n.stop(t + 0.06);
  }

  bass(t, freq, len) {
    const o = this.ctx.createOscillator();
    o.type = "sawtooth";
    o.frequency.value = freq;
    const f = this.ctx.createBiquadFilter();
    f.type = "lowpass";
    f.frequency.setValueAtTime(900 + this.intensity * 600, t);
    f.frequency.exponentialRampToValueAtTime(160, t + len);
    o.connect(f).connect(this.env(t, 0.2, 0.005, len));
    o.start(t);
    o.stop(t + len + 0.05);
  }

  pad(t, chord, len, gain) {
    for (const n of chord) {
      for (const detune of [-8, 8]) {
        const o = this.ctx.createOscillator();
        o.type = "sawtooth";
        o.frequency.value = NOTE(n);
        o.detune.value = detune;
        const f = this.ctx.createBiquadFilter();
        f.type = "lowpass";
        f.frequency.value = 900;
        const g = this.ctx.createGain();
        g.gain.setValueAtTime(0.0001, t);
        g.gain.linearRampToValueAtTime(gain / 3, t + len * 0.25);
        g.gain.linearRampToValueAtTime(0.0001, t + len);
        o.connect(f).connect(g).connect(this.tone);
        o.start(t);
        o.stop(t + len + 0.05);
      }
    }
  }

  pluck(t, freq, gain, type, len, echo = false) {
    const o = this.ctx.createOscillator();
    o.type = type;
    o.frequency.value = freq;
    const g = this.env(t, gain, 0.004, len);
    o.connect(g);
    if (echo) g.connect(this.delay);
    o.start(t);
    o.stop(t + len + 0.05);
  }
}

function noiseBuffer(ctx) {
  const b = ctx.createBuffer(1, ctx.sampleRate * 0.5, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
  return b;
}
