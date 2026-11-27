// The big words over the lane: "Sam's turn" before each frame and STRIKE! / SPARE! / 7 pins
// after each ball. It uses the page's #countdown element, which screen readers announce.
// Driven by the game state (not events), so a remote screen that joins mid-turn shows it too.

export function resultWords(last) {
  if (last.mark === "X") return { text: "STRIKE!", kind: "strike" };
  if (last.mark === "/") return { text: "SPARE!", kind: "spare" };
  if (last.mark === "skip") return { text: "Turn skipped", kind: "pins" };
  if (last.pins === 0) return { text: last.gutter ? "Gutter ball" : "Missed!", kind: "gutter" };
  return { text: `${last.pins} pin${last.pins === 1 ? "" : "s"}`, kind: "pins" };
}

export class Banner {
  constructor(el) {
    this.el = el;
    this.shown = "";
  }

  update(game) {
    if (!this.el) return;
    let text = "", sub = "", kind = "";
    if (game.phase === "intro") {
      const bowler = game.players.get(game.order[game.turn]);
      if (bowler) {
        text = `${bowler.name}'s turn`;
        sub = `Frame ${game.turnFrame}`;
        kind = "turn";
      }
    } else if (game.phase === "score" && game.last) {
      ({ text, kind } = resultWords(game.last));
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
    // Restart the CSS "pop" animation for each new message.
    this.el.classList.remove("pop", "go");
    void this.el.offsetWidth;
    if (text) this.el.classList.add("pop");
  }

  clear() {
    if (!this.el) return;
    this.el.replaceChildren();
    this.el.classList.add("hidden");
    delete this.el.dataset.kind;
    this.shown = "";
  }
}
