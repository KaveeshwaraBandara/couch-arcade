// The big words over the course: "Hole 3 · Par 3" during the fly-over, "Putt!" as play starts,
// "Mia: Birdie!" (and better) as balls drop, and the clock's warning. It uses the page's #countdown
// element, which screen readers announce. The fly-over words come from the game state, so a remote
// screen that joins mid-hole shows them too; the rest come from events.
import { HOLES } from "../holes.js";
import { HURRY_AT } from "../constants.js";
import { scoreName } from "../sim/game.js";

const SHOW = 2.2; // seconds a "Birdie!" stays up

export class Banner {
  constructor(el) {
    this.el = el;
    this.shown = "";
    this.queue = []; // { text, sub, kind, until }
    this.time = 0;
  }

  update(game, events, dt) {
    if (!this.el) return;
    this.time += dt;
    for (const ev of events) {
      if (ev.kind === "holed" && ev.strokes - ev.par <= -1) {
        const p = game.players?.get(ev.pid);
        this.push(scoreName(ev.strokes, ev.par), p?.name ?? "", ev.strokes === 1 ? "ace" : "birdie");
      } else if (ev.kind === "hurry") this.push(`${HURRY_AT} seconds left!`, "", "hurry");
    }
    this.queue = this.queue.filter((q) => q.until > this.time);
    let text = "", sub = "", kind = "";
    if (game.phase === "intro") {
      const def = HOLES[game.holes?.[game.index]];
      text = `Hole ${game.index + 1}`;
      sub = def ? `Par ${def.par} · ${def.name}` : "";
      kind = "hole";
    } else if (game.phase === "play" && game.timer < 1.1) {
      text = "Putt!";
      kind = "go";
    } else if (game.phase === "play" && this.queue.length) {
      ({ text, sub, kind } = this.queue[0]);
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
  }

  push(text, sub, kind) {
    const start = Math.max(this.time, this.queue.at(-1)?.until ?? 0);
    this.queue.push({ text, sub, kind, until: start + SHOW });
  }

  clear() {
    if (!this.el) return;
    this.el.replaceChildren();
    this.el.classList.add("hidden");
    delete this.el.dataset.kind;
    this.shown = "";
    this.queue = [];
  }
}
