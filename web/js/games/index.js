// Every game on Couch Arcade. The rest of the site (rooms, phones, lobby, network) is shared;
// each game is a module with:
//
//   meta                  { id, name, blurb, players: [min, max] }
//   controllerConfig()    what the phone shows: { layout: "wheel" | "bowl" | "arena" | "putt" | "draw", picker: { tracks, cars, colours } }
//   createHost(ctx, saved?)   the game on the big screen (host.html). Returns a session:
//       state               the game's live state (for ?debug and saving)
//       ready               a promise that resolves when its graphics are up
//       join(pid, name, kind) → true if new, leave(pid)
//       message(pid, msg)   a phone message the platform didn't handle itself
//       keyboard(keys, players)   keyboard players' keys (players: [{ pid, keys }])
//       phase()             "lobby" | "results" | anything else while playing
//       playing()           true while each phone's status changes all the time (it's then sent
//                           twice a second); false if the game tells phones whenever it changes
//       canStart()          true if there's anyone to play with
//       start() → true if it started, toLobby()
//       readyInfo()         { ready, total } phone players who have tapped READY
//       step(dt) → events   one fixed physics step (1/60 s), only ever on the host
//       timeScale()         1, or less for slow motion
//       frame(dt, events)   draw (and play sounds)
//       status(pid)         what that player's phone shows (the platform adds lobby fields)
//       snapshot(events, ts)  a message for remote screens; forceFull() before a new screen's first one
//       players()           player cards: [{ pid, name, kind, connected, ready, ping, color, icon }]
//       renderHud(el), renderResults(el), save(), destroy()
//       labels              { eyebrow, again, start, lobbyTitle, lobbyHint, keysHint }: words on the host page
//                           (keyboard: false hides "Add keyboard player" for a game that can't use one)
//       setLowGraphics(on)  fewer pixels and particles (render/quality.js decides when)
//   createScreen(ctx)     the game on a remote screen (screen.html): decode, blend, frame, players(),
//                         setLowGraphics(), …
//
// To add a game: make games/<id>/index.js exporting that, then add it to GAMES below.
import tiltRacers from "./tilt-racers/index.js";
import strikeNight from "./strike-night/index.js";
import saucerSumo from "./saucer-sumo/index.js";
import lagoonLinks from "./lagoon-links/index.js";
import scribbleRush from "./scribble-rush/index.js";

export const GAMES = [tiltRacers, strikeNight, saucerSumo, lagoonLinks, scribbleRush];
export const gameById = (id) => GAMES.find((g) => g.meta.id === id) ?? GAMES[0];
