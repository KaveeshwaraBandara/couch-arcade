// Lagoon Links: mini golf for up to 8 players on a tropical island, everyone putting at once.
// sim/ is the game (holes, ball physics, computer golfers, scoring, snapshots; no DOM), render3d/
// and render/ draw it. holes.js has the nine holes. See web/js/games/index.js for what each
// export does.
import { meta, controllerConfig } from "./meta.js";
import { createLinksHost } from "./host.js";
import { createLinksScreen } from "./screen.js";

export default { meta, controllerConfig, createHost: createLinksHost, createScreen: createLinksScreen };
