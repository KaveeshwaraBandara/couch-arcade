// Graphics quality on the big screens. "Low" draws fewer pixels (resolution 1 instead of up to 2
// on sharp screens) and fewer particles. It switches on by itself when frames keep taking longer
// than SLOW_FRAME_MS (under 50 fps); the Graphics button picks high or low by hand, and that
// choice is remembered on this computer (and then nothing switches by itself).

export const SLOW_FRAME_MS = 20;
const SLOW_SECONDS = 3; // this long with mostly slow frames before switching
const WARMUP_SECONDS = 3; // ignore the first moments: graphics are still loading then

// Watches frame times. add(gap) takes the real seconds since the last frame, and returns true
// once frames have been slow for long enough. Pure logic (no DOM), unit-tested in Node.
export class FrameWatch {
  constructor({ slowMs = SLOW_FRAME_MS, slowFor = SLOW_SECONDS, warmup = WARMUP_SECONDS } = {}) {
    Object.assign(this, { slowMs, slowFor, warmup });
    this.reset();
  }

  reset() {
    this.age = 0;
    this.avg = null; // smoothed frame time, seconds
    this.slow = 0; // seconds spent slow, less any time spent fast
  }

  add(dt) {
    if (dt > 1) return false; // a pause (the tab was hidden), not a slow computer
    this.age += dt;
    if (this.age < this.warmup) return false;
    // A smoothed average, so one hiccup (a garbage collection, a tab switch) doesn't count.
    this.avg = this.avg === null ? dt : this.avg + (dt - this.avg) * 0.1;
    if (this.avg * 1000 > this.slowMs) this.slow += dt;
    else this.slow = Math.max(0, this.slow - dt);
    return this.slow >= this.slowFor;
  }
}

const KEY = "ca-graphics"; // "high" | "low", only when chosen by hand
const readChoice = () => { try { return localStorage.getItem(KEY); } catch { return null; } };

// The page's quality: call tick(gap) every frame with the real (not capped) seconds since the
// last one; onChange(low) runs whenever it changes.
export function createQuality(button, onChange) {
  let choice = readChoice(); // null = automatic
  let autoLow = false;
  const watch = new FrameWatch();
  const isLow = () => (choice ? choice === "low" : autoLow);

  const paint = () => {
    if (!button) return;
    button.textContent = `Graphics: ${isLow() ? "low" : "high"}${choice ? "" : " (auto)"}`;
    button.setAttribute("aria-pressed", String(!isLow()));
  };
  button?.addEventListener("click", () => {
    choice = isLow() ? "high" : "low";
    try { localStorage.setItem(KEY, choice); } catch {}
    paint();
    onChange(isLow());
  });
  paint();

  return {
    get low() { return isLow(); },
    label: () => `${isLow() ? "low" : "high"}${choice ? "" : " (auto)"}`,
    tick(dt) {
      if (choice || autoLow) return;
      if (watch.add(dt)) {
        autoLow = true;
        paint();
        onChange(true);
      }
    },
  };
}
