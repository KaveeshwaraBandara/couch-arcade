// Debug helpers, only active when the page address has ?debug in it.

export const DEBUG = typeof location !== "undefined" && new URLSearchParams(location.search).has("debug");

// A small frames-per-second readout in the bottom-left corner. It also keeps the latest value
// in data-fps, so automated tests can read it.
export class FpsMeter {
  constructor() {
    // One readout per page, even when the host switches games (each game's renderer makes a meter).
    this.el = document.querySelector(".fps") ?? document.createElement("div");
    this.el.className = "fps";
    this.el.setAttribute("aria-hidden", "true");
    document.body.append(this.el);
    this.frames = 0;
    this.time = 0;
    this.worst = 0;
  }

  tick(dt) {
    this.frames++;
    this.time += dt;
    this.worst = Math.max(this.worst, dt);
    if (this.time < 0.5) return;
    const fps = this.frames / this.time;
    this.el.textContent = `${Math.round(fps)} fps · worst ${Math.round(this.worst * 1000)} ms`;
    this.el.dataset.fps = fps.toFixed(1);
    this.frames = 0;
    this.time = 0;
    this.worst = 0;
  }
}
