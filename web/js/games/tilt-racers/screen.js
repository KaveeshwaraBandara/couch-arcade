// Tilt Racers on a remote screen: rebuilds the race from the host's snapshots and draws it.
import { SnapshotDecoder, eventsFromSnapshot } from "../../sim/snapshot.js";
import { createRenderer } from "../../render/renderer.js";
import { GameAudio } from "../../render/audio.js";
import { blendCars } from "../../snapshot-buffer.js";
import { playerCards, renderHud, renderResults } from "./ui.js";

export function createRacersScreen(ctx) {
  const decoder = new SnapshotDecoder(); // full snapshots + deltas → the race
  const audio = new GameAudio();
  let renderer = null;
  let low = false;
  const ready = createRenderer(ctx.canvas).then((r) => { renderer = r; r.setLow(low); });
  return {
    ready,
    audio,
    decode: (msg) => decoder.apply(msg), // null until the first full snapshot
    events: (msg) => eventsFromSnapshot(msg),
    blend: blendCars,
    frame(race, dt, events) {
      renderer?.frame(race, dt, events);
      audio.update(race, events);
    },
    phase: (race) => race.phase,
    players: (race) => playerCards(race),
    renderHud: (el, race) => renderHud(el, race),
    renderResults: (el, race) => renderResults(el, race),
    labels: { eyebrow: "Race finished" },
    setLowGraphics(on) { low = on; renderer?.setLow(on); },
    destroy() {
      ready.then(() => renderer?.app.destroy(true, { children: true })).catch(() => {});
      audio.close();
    },
  };
}
