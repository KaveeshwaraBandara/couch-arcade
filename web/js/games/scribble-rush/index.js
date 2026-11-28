// Scribble Rush: a drawing and guessing party game for 2 to 8 players. One player draws a word on
// their phone; the drawing appears on the big screen as they draw, and everyone else races to
// guess it. sim/ is the game (words, guesses, points, the drawing, snapshots; no DOM), render/
// draws it. words.js has the word lists. See web/js/games/index.js for what each export does.
import { meta, controllerConfig } from "./meta.js";
import { createScribbleHost } from "./host.js";
import { createScribbleScreen } from "./screen.js";

export default { meta, controllerConfig, createHost: createScribbleHost, createScreen: createScribbleScreen };
