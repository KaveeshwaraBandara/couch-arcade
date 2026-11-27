// Tilt Racers: top-down kart racing. Its simulation lives in web/js/sim/ and its drawing in
// web/js/render/ (it was the first game); this module plugs it into the platform.
// See web/js/games/index.js for what each export does.
import { createRacersHost } from "./host.js";
import { createRacersScreen } from "./screen.js";

export default {
  meta: {
    id: "tilt-racers",
    name: "Tilt Racers",
    blurb: "Top-down kart racing. Tilt to steer, hold BOOST to drift, grab item boxes.",
    players: [1, 8],
  },
  // The phone is a steering wheel with BOOST and USE; the lobby picks a track, a car and a colour.
  controllerConfig: () => ({ layout: "wheel", picker: { tracks: true, cars: true, colours: true } }),
  createHost: createRacersHost,
  createScreen: createRacersScreen,
};
