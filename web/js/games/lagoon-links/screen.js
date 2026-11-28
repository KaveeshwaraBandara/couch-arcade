// Lagoon Links on a remote screen: rebuilds the game from the host's snapshots and draws it.
import { LinksSnapshotDecoder, eventsFromSnapshot, blendLinks } from "./sim/snapshot.js";
import { createLinksView } from "./view.js";
import { LinksAudio } from "./render/audio.js";
import { playerCards, renderHud, renderResults } from "./ui.js";

export function createLinksScreen(ctx) {
  const decoder = new LinksSnapshotDecoder();
  const audio = new LinksAudio();
  let renderer = null;
  let low = false;
  const ready = createLinksView(ctx.canvas).then((r) => { renderer = r; r.setLow(low); });
  return {
    ready,
    audio,
    decode: (msg) => decoder.apply(msg), // null until the first full snapshot
    events: (msg) => eventsFromSnapshot(msg),
    blend: blendLinks,
    frame(game, dt, events) {
      renderer?.frame(game, dt, events);
      audio.update(game, events, dt);
    },
    phase: (game) => game.phase,
    players: (game) => playerCards(game),
    renderHud: (el, game) => renderHud(el, game),
    renderResults: (el, game) => renderResults(el, game),
    labels: { eyebrow: "Champion golfer" },
    setLowGraphics(on) { low = on; renderer?.setLow(on); },
    destroy() {
      ready.then(() => renderer?.destroy()).catch(() => {});
      audio.close();
    },
  };
}
