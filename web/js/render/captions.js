// Captions for sound cues on the big screens, for anyone who can't hear the game (or has the sound
// off): "[Lap chime: Ada]", "[Strike fanfare]". Each game's audio says what it plays (cues()).
// The same caption again within a moment counts up ("[Thud] ×3") instead of filling the screen.

const SHOW_FOR = 2500; // ms each caption stays up
const MAX_LINES = 3;
const MERGE_WITHIN = 1200; // ms: a repeat this soon is counted on the same line

export class Captions {
  constructor(el) {
    this.el = el;
    this.lines = []; // { text, count, at, node }
  }

  show(text, now = performance.now()) {
    if (!this.el) return;
    const last = this.lines[this.lines.length - 1];
    if (last && last.text === text && now - last.at < MERGE_WITHIN) {
      last.count++;
      last.at = now;
      last.node.textContent = `[${text}] ×${last.count}`;
      return;
    }
    const node = document.createElement("span");
    node.textContent = `[${text}]`;
    this.el.append(node);
    this.lines.push({ text, count: 1, at: now, node });
    while (this.lines.length > MAX_LINES) this.lines.shift().node.remove();
  }

  // Called every frame: old captions go away.
  update(now = performance.now()) {
    while (this.lines.length && now - this.lines[0].at > SHOW_FOR) this.lines.shift().node.remove();
  }

  clear() {
    for (const l of this.lines) l.node.remove();
    this.lines = [];
  }
}
