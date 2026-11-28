// Saucer Sumo on a remote screen: rebuilds the game from the host's snapshots and draws it.
import { SumoSnapshotDecoder, eventsFromSnapshot, blendSumo } from "./sim/snapshot.js";
import { createSumoView } from "./view.js";
import { SumoAudio } from "./render/audio.js";
import { playerCards, renderHud, renderResults } from "./ui.js";

export function createSumoScreen(ctx) {
  const decoder = new SumoSnapshotDecoder();
  const audio = new SumoAudio();
  let renderer = null;
  let low = false;
  const ready = createSumoView(ctx.canvas).then((r) => { renderer = r; r.setLow(low); });
  return {
    ready,
    audio,
    decode: (msg) => decoder.apply(msg), // null until the first full snapshot
    events: (msg) => eventsFromSnapshot(msg),
    blend: blendSumo,
    frame(game, dt, events) {
      renderer?.frame(game, dt, events);
      audio.update(game, events);
    },
    phase: (game) => game.phase,
    players: (game) => playerCards(game),
    renderHud: (el, game) => renderHud(el, game),
    renderResults: (el, game) => renderResults(el, game),
    labels: { eyebrow: "Champion" },
    setLowGraphics(on) { low = on; renderer?.setLow(on); },
    destroy() {
      ready.then(() => renderer?.destroy()).catch(() => {});
      audio.close();
    },
  };
}
