// The big words over the arena: "Round 2", then 3, 2, 1, GO!, then "Mia wins the round!" (or a
// draw). It uses the page's #countdown element, which screen readers announce. Driven by the
// game state (not events), so a remote screen that joins mid-round shows it too.
import { COUNTDOWN } from "../constants.js";

export class Banner {
  constructor(el) {
    this.el = el;
    this.shown = "";
  }

  update(game) {
    if (!this.el) return;
    let text = "", sub = "", kind = "";
    if (game.phase === "countdown") {
      const n = Math.ceil(COUNTDOWN - game.timer);
      text = n > 0 ? String(n) : "GO!";
      sub = n === COUNTDOWN ? `Round ${game.round}` : "";
      kind = "count";
    } else if (game.phase === "fight" && game.timer < 0.8) {
      text = "GO!";
      kind = "go";
    } else if (game.phase === "roundOver") {
      const w = game.players.get(game.roundWinner);
      text = w ? `${w.name} wins the round!` : "Nobody's left: a draw!";
      kind = "round";
    }
    const key = `${kind}|${text}|${sub}`;
    if (key === this.shown) return;
    this.shown = key;
    this.el.replaceChildren(text);
    if (sub) {
      const small = document.createElement("small");
      small.textContent = sub;
      this.el.append(small);
    }
    this.el.dataset.kind = kind;
    this.el.classList.toggle("hidden", !text);
    this.el.classList.remove("pop", "go");
    void this.el.offsetWidth;
    if (text) this.el.classList.add("pop");
    if (kind === "go") this.el.classList.add("go");
  }

  clear() {
    if (!this.el) return;
    this.el.replaceChildren();
    this.el.classList.add("hidden");
    delete this.el.dataset.kind;
    this.shown = "";
  }
}
