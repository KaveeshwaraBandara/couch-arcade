// Tilt Racers on a remote screen: rebuilds the race from the host's snapshots and draws it.
import { SnapshotDecoder, eventsFromSnapshot } from "../../sim/snapshot.js";
import { createRaceView } from "./view.js";
import { GameAudio } from "../../render/audio.js";
import { blendCars } from "../../snapshot-buffer.js";
import { playerCards, renderHud, renderResults } from "./ui.js";

export function createRacersScreen(ctx) {
  const decoder = new SnapshotDecoder(); // full snapshots + deltas → the race
  const audio = new GameAudio();
  const view = createRaceView(ctx.canvas, { mode: "3d" });
  let lookKey = "", viewKind = "3d";
  return {
    get ready() { return view.ready; },
    audio,
    decode: (msg) => decoder.apply(msg), // null until the first full snapshot
    events: (msg) => eventsFromSnapshot(msg),
    blend: blendCars,
    frame(race, dt, events) {
      // The host's sky and weather choice comes with the snapshots.
      const key = JSON.stringify(race.look ?? null);
      if (key !== lookKey) {
        lookKey = key;
        // Show the race the way the host does: 3D or the classic 2D view.
        const want = race.look?.view ?? "3d";
        if (want !== viewKind) { viewKind = want; view.use(want); }
        view.setLook(race.look ?? { time: null, rain: false });
      }
      view.frame(race, dt, events);
      audio.update(race, events);
    },
    phase: (race) => race.phase,
    players: (race) => playerCards(race),
    renderHud: (el, race) => renderHud(el, race),
    renderResults: (el, race) => renderResults(el, race),
    labels: { eyebrow: "Race finished" },
    setLowGraphics(on) { view.setLow(on); },
    destroy() {
      view.destroy();
      audio.close();
    },
  };
}
