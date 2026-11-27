// HTML overlays drawn on top of the game canvas: the big animated 3-2-1-GO countdown.

export class CountdownOverlay {
  constructor(el) {
    this.el = el;
    this.shown = "";
  }

  update(race) {
    if (!this.el) return; // pages without a countdown (the home page's live preview)
    let text = "";
    if (race.phase === "countdown") {
      const n = Math.ceil(race.countdown);
      text = n > 3 ? "3" : n > 0 ? String(n) : "GO!";
    } else if (race.phase === "racing" && race.time < 0.8) {
      text = "GO!";
    }
    if (text === this.shown) return;
    this.shown = text;
    this.el.textContent = text;
    this.el.classList.toggle("hidden", !text);
    this.el.classList.toggle("go", text === "GO!");
    // Restart the CSS "pop" animation for every new number.
    this.el.classList.remove("pop");
    void this.el.offsetWidth;
    if (text) this.el.classList.add("pop");
  }
}
