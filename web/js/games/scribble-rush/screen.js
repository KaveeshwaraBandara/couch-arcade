// Scribble Rush on a remote screen: rebuilds the game from the host's snapshots and draws it.
// Guessers far away watch the drawing here and guess on their phones.
import { ScribbleSnapshotDecoder, eventsFromSnapshot, blendScribble } from "./sim/snapshot.js";
import { createScribbleView } from "./render/view.js";
import { ScribbleAudio } from "./render/audio.js";
import { playerCards, renderHud, renderResults } from "./ui.js";

export function createScribbleScreen(ctx) {
  const decoder = new ScribbleSnapshotDecoder();
  const audio = new ScribbleAudio();
  const view = createScribbleView(ctx.canvas);
  return {
    ready: Promise.resolve(),
    audio,
    decode: (msg) => decoder.apply(msg), // null until the first full snapshot
    events: (msg) => eventsFromSnapshot(msg),
    blend: blendScribble,
    frame(game, dt, events) {
      view.frame(game, dt, events);
      audio.update(game, events, dt);
    },
    phase: (game) => game.phase,
    players: (game) => playerCards(game),
    renderHud: (el, game) => renderHud(el, game),
    renderResults: (el, game) => renderResults(el, game),
    labels: { eyebrow: "Top scribbler" },
    setLowGraphics(on) { view.setLow(on); },
    destroy() {
      view.destroy();
      audio.close();
    },
  };
}
