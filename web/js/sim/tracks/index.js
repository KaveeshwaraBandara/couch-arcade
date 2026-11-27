// Every track in the game. To add one: make a JSON file next to this one (copy an existing
// track), import it below, and add it to the list.
import speedway from "./speedway.json" with { type: "json" };
import twisty from "./twisty.json" with { type: "json" };
import figure8 from "./figure8.json" with { type: "json" };
import { buildTrack } from "../track.js";

export const TRACK_LIST = [speedway, twisty, figure8].map((def) => buildTrack(def));
export const TRACKS = Object.fromEntries(TRACK_LIST.map((t) => [t.id, t]));
export const DEFAULT_TRACK = TRACKS.speedway;

export const trackById = (id) => TRACKS[id] ?? DEFAULT_TRACK;
