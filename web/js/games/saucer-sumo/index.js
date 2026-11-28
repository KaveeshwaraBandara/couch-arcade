// Saucer Sumo: a party game for up to 8 hover-saucers on a floating arena of hexagonal tiles.
// Ram the others off the edge; the arena crumbles from the outside in; the last one left wins the
// round. sim/ is the game (rules, physics, bots, snapshots; no DOM), render3d/ and render/ draw
// it. See web/js/games/index.js for what each export does.
import { meta, controllerConfig } from "./meta.js";
import { createSumoHost } from "./host.js";
import { createSumoScreen } from "./screen.js";

export default { meta, controllerConfig, createHost: createSumoHost, createScreen: createSumoScreen };
