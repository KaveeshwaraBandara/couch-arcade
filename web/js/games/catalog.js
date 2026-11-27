// The list of games with just their names and phone layouts: what phones and the home page need,
// without any game's graphics code. Keep it in step with games/index.js.
import * as tiltRacers from "./tilt-racers/meta.js";
import * as strikeNight from "./strike-night/meta.js";

export const CATALOG = [tiltRacers, strikeNight];
export const catalogById = (id) => CATALOG.find((g) => g.meta.id === id) ?? CATALOG[0];
