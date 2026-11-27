// Tilt Racers: top-down kart racing. Its simulation lives in web/js/sim/ and its drawing in
// web/js/render/ (it was the first game); this module plugs it into the platform.
// See web/js/games/index.js for what each export does.
import { meta, controllerConfig } from "./meta.js";
import { createRacersHost } from "./host.js";
import { createRacersScreen } from "./screen.js";

export default { meta, controllerConfig, createHost: createRacersHost, createScreen: createRacersScreen };
