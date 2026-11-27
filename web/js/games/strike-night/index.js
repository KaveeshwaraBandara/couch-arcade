// Strike Night: neon ten-pin bowling for 1–6 players, who take turns swinging their phones.
// sim/ is the game (rules, physics, snapshots; no DOM), render/ draws it, scoring.js keeps score.
// See web/js/games/index.js for what each export does.
import { meta, controllerConfig } from "./meta.js";
import { createBowlingHost } from "./host.js";
import { createBowlingScreen } from "./screen.js";

export default { meta, controllerConfig, createHost: createBowlingHost, createScreen: createBowlingScreen };
