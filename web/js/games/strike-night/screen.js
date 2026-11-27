// Strike Night on a remote screen: rebuilds the game from the host's snapshots and draws it.
import { BowlingSnapshotDecoder, eventsFromSnapshot, blendBowling } from "./sim/snapshot.js";
import { createBowlingRenderer } from "./render/renderer.js";
import { BowlingAudio } from "./render/audio.js";
import { playerCards, renderHud, renderResults } from "./ui.js";

export function createBowlingScreen(ctx) {
  const decoder = new BowlingSnapshotDecoder();
  const audio = new BowlingAudio();
  let renderer = null;
  let low = false;
  const ready = createBowlingRenderer(ctx.canvas).then((r) => { renderer = r; r.setLow(low); });
  return {
    ready,
    audio,
    decode: (msg) => decoder.apply(msg), // null until the first full snapshot
    events: (msg) => eventsFromSnapshot(msg),
    blend: blendBowling,
    frame(game, dt, events) {
      renderer?.frame(game, dt, events);
      audio.update(game, events);
    },
    phase: (game) => game.phase,
    players: (game) => playerCards(game),
    renderHud: (el, game) => renderHud(el, game),
    renderResults: (el, game) => renderResults(el, game),
    labels: { eyebrow: "Game over" },
    setLowGraphics(on) { low = on; renderer?.setLow(on); },
    destroy() {
      ready.then(() => renderer?.destroy()).catch(() => {});
      audio.close();
    },
  };
}
