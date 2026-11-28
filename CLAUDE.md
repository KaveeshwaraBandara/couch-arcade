# Couch Arcade: project rules

Couch Arcade is a browser party game platform. A laptop or TV runs the game (`host.html`), phones join by QR code as controllers (`play.html`), far-away friends watch and join from `screen.html`, and a Cloudflare Worker + Durable Object relay (`relay/src/index.js`) passes messages between them. Tilt Racers is the first game.

Read this file before changing anything. Keep it up to date when we decide something new.

## Rules

- **No AI attribution.** Never add `Co-Authored-By`, "Generated with Claude Code", or any Claude/AI attribution to commits, PRs, code comments or docs.
- **Everything stays free.**
  - Hosting: GitHub Pages (website) and the Cloudflare Workers free plan (relay).
  - Libraries: open-source with a permissive license only (MIT, BSD, Apache-2.0, ISC).
  - Art and sound: CC0, or CC-BY 4.0 with a credit, or made by us (including sounds and music synthesized in code). No real car brands, logos or number plates.
  - Record the source and license of every asset in `web/public/assets/CREDITS.md`.
- **Commits:** small and focused, one feature each, with a clear message in the imperative mood ("Add drift smoke particles").
- **Relay budget:** the free plan gives about 2 million incoming WebSocket messages a day (100,000 Durable Object requests, incoming messages count 20 to 1). Never raise a message rate without writing down why. Prefer sending only when something changes.
- **Phones are the controllers.** They must work on iPhone Safari and Android Chrome. Motion sensors need HTTPS, and iOS also needs a permission tap (`DeviceOrientationEvent.requestPermission()` from a click).
- **Readable for a beginner:** short files, one job per module, comments that explain *why* (not what).
- **Keep the simulation and the drawing apart.** `sim/` never touches the DOM; physics runs at a fixed 60 steps a second on the host; `render/` only draws. The same goes for a game's own `sim/` and `render/` folders under `games/<id>/`.
- **Gameplay numbers live in constants files:** Tilt Racers' in `web/js/sim/constants.js`, every other game's in `web/js/games/<id>/constants.js`. Don't scatter magic numbers through the code.
- **To add a track:** copy a JSON file in `web/js/sim/tracks/`, edit `control` points (in driving order, first point = start line, world is 1600×900), `roadWidth`, `itemRows`, `theme` and optional `bridge`, then add it to `tracks/index.js`. Keep corners at a radius of 70+ units; `tests/unit/tracks.test.js` checks every track can be raced.
- **Words on the home page and phone controller** come from `web/js/i18n-strings.js` (English and Sinhala). Add a key to every language (`tests/unit/i18n.test.js` checks). The Sinhala text is a first draft that still needs a native speaker's review.
- **Accessibility:** player colours (`COLORS`) are a colour-blind-safe set; wherever a colour identifies a player, show their number too (`playerNumber(color)`). Every sound needs words for captions: add them to the game audio's `cues()`. Give menus and groups a label screen readers can read.
- **Platform vs game:** `host.js`, `screen.js` and `play.js` must not know game rules; anything game-specific goes in `web/js/games/<id>/` behind the interface described in `games/index.js`.
- **Bots run only on the host**, inside `step()`. Only cars with `kind: "phone"` are sent messages.
- **Pin dependency versions** exactly in `package.json` (no `^` or `~`).

## Message rates (keep this table up to date)

Every message a phone, screen or host sends to the relay is an incoming message on the free plan.

| Who | What | Rate | Why |
|---|---|---|---|
| Phone | controls `in` (steering, BOOST, GAS, BRAKE, DRIFT) | countdown and race only; when steering moves > 2/100 or any button changes, at most 20/s; heartbeat 2/s when still | low input lag without a fixed stream (`controller/input-sender.js`). The gamepad's buttons only add messages when pressed or let go |
| Phone | `in` for Saucer Sumo (stick `x`/`y`, DASH `d`, BRACE `b`) | countdown, fight and round over only; when the stick moves or a button changes, at most 20/s; heartbeat 2/s when still; a DASH tap is sent once | same reasons as racing (`controller/arena.js`) |
| Phone | `cam` | one per tap of the camera button | the big screen's camera for that player (chase, far, hood) |
| Phone | `ping` (carries its last round trip) | every 2 s | connection dot on the phone, ms on the host's player card |
| Phone | `aim` (Strike Night) | only while dragging the little lane or holding ◀ ▶ on your turn, when it changes, at most 10/s (the last position is always sent) | the big screen shows where you're lining up (`controller/bowl.js`) |
| Phone | `bowl` (Strike Night) | one per throw | |
| Phone | `aim` with an angle `a` (Lagoon Links) | only on your putt while aiming on the map or holding ◀ ▶, when it changes, at most 10/s (the last angle is always sent) | the big screen shows your aim line (`controller/putt.js`) |
| Phone | `putt` (Lagoon Links) | one per putt | |
| Phone | `ink` (Scribble Rush) | only the drawer, only while the finger moves (or on undo, fill, clear), one batch per 100 ms (at most 10/s, up to 120 points each); 20/s while resending after the host saw a gap | the drawing on every screen (`controller/ink-outbox.js`); numbered (`q`) so a lost one is noticed |
| Phone | `guess` (Scribble Rush) | at most one per 0.7 s (the host drops faster ones), typed mode only | |
| Phone | `word`, `award` (Scribble Rush) | one per turn (the word chosen); one per tap of who got it (shout mode) | |
| Host | `pong` | one per phone ping | answers the phone's ping |
| Host, screen | `ping` to the relay (the relay answers) | every 2 s each | host status pill and the screen's "live" pill |
| Host | `you` status to each phone | Tilt Racers and Saucer Sumo: 2/s during countdown and race (or round); Strike Night: only when the phase changes (about 4 per ball); Lagoon Links: only when that player's ball changes (putted, stopped, holed, in the water, about 3 per putt) or the hole's phase changes; Scribble Rush: only on events (a guess to that guesser, someone gets it, a letter shows, a phase change, a request to resend ink; phones count the clock down themselves); otherwise only when something changes | phone screen shows place, lap, turn, still in or knocked off, lobby state |
| Host | `buzz` | per bump (max ~3/s per car or saucer), boost (Saucer Sumo: each dash, which also starts the phone's DASH recharge ring), lap (round won), finish, hit (knocked off), item (you knocked someone off) | haptics |
| Host | `state` snapshot to screens | 15/s, only while a remote screen is connected (a full one each second, deltas between) | remote screens |

README.md ("Free plan limits and the message budget") turns these into hours of play per day.

## Layout

```
web/                 Vite site root (pages + JS + CSS)
  index.html         home page
  host.html          big screen: runs the game
  play.html          phone controller
  screen.html        remote screen for far-away friends
  js/                page scripts and shared modules
    host.js, screen.js, play.js   the platform: rooms, phones, lobby, main loop (same for every game)
    games/           one folder per game + index.js (the list, and what a game module must export)
      tilt-racers/   plugs Tilt Racers into the platform (its sim/ and render/ are below); view.js
                     picks the 3D or 2D renderer and falls back to 2D without WebGL2
      strike-night/  Strike Night bowling: constants.js, scoring.js, sim/ (rules, Rapier ball and pin
                     physics, snapshots; no DOM), render3d/ (the 3D bowling centre, three.js), render/
                     (sounds, and the 2D view used without WebGL2), view.js (picks 3D or 2D), host/screen sessions
      saucer-sumo/   Saucer Sumo: constants.js, sim/ (hex arena and its collapse, saucer physics, bots,
                     rounds, snapshots; no DOM), render3d/ (the sky arena, saucers, effects, camera),
                     render/ (sounds, banners, results icons, the 2D view used without WebGL2), view.js
      lagoon-links/  Lagoon Links mini golf: constants.js, holes.js (the nine hole plans), sim/ (course
                     building, ball physics, moving parts, bots, rounds, snapshots; no DOM), render3d/
                     (the island, holes, parts, balls, effects, camera), render/ (sounds, banners, results
                     icons, the 2D view used without WebGL2), view.js
      scribble-rush/ Scribble Rush draw and guess: constants.js, words.js (English and Sinhala, easy/medium/
                     hard), sim/ (turns, points, guess checking in match.js, the drawing format in ink.js,
                     snapshots; no DOM), render/ (paper.js draws a drawing the same on every screen, view.js
                     the desk and paper, sounds), ui.js (the HUD round the paper, results with the gallery)
    sim/             simulation only (no DOM, runs in Node): physics, driving, laps, items,
                     slipstream, catch-up, AI drivers, lobby rules, snapshots
      constants.js   EVERY gameplay number (speeds, drift, items, bots…): tune the game here
      tracks/        one JSON file per track + index.js listing them
    render/          drawing only (Tilt Racers' 2D view, sounds, music.js: background music synthesized in code)
    render3d/        Tilt Racers' 3D view (three.js, loaded only when used): track-geo, road, scenery,
                     look (sky, light, weather), cars, fx, items3d, director (cameras, split screen), hud3d
  css/style.css      shared styles
  public/            static files copied as-is (assets, icons, manifest)
relay/               Cloudflare Worker relay (own package.json, deployed with wrangler)
tools/               perf check, Lighthouse check, screenshots, icon and asset scripts
docs/                the README's screenshots and GIF (npm run screenshots)
tests/               Playwright end-to-end tests; tests/unit/ has Node unit tests
dist/                build output (not committed)
```

## Run, test and deploy

One-time setup (installs site deps, relay deps and the Playwright browser):

```bash
npm run setup
```

Day to day:

| Command | What it does |
|---|---|
| `npm run dev` | Vite dev server on http://localhost:5173 (also on your LAN, `--host`) |
| `npm run relay:dev` | Local relay on http://localhost:8787 (wrangler dev) |
| `npm run build` | Production build into `dist/` |
| `npm run preview` | Serves `dist/` on http://localhost:4173 |
| `npm test` | Unit tests, then the Playwright end-to-end tests |
| `npm run test:unit` | Node unit tests for the simulation (`tests/unit/`, no browser) |
| `npm run lighthouse` | Builds, then checks every page with Lighthouse (accessibility, best practices); fails under 90 |
| `npm run screenshots` | Retakes the README's screenshots and GIFs into `docs/` (needs `npm run relay:dev`, `npm run dev` and ffmpeg; `ONLY=racing`, `bowling`, `sumo`, `golf` or `draw` retakes one game's; `tools/sketch.mjs` is the lighthouse drawn for Scribble Rush's) |
| `npm run perf` | Builds, then measures each page's first-load size (limit 1.5 MB; 8 MB for host and screen, which also fetch the 3D car and sky photos in the background) and the host's frame rate with the CPU slowed 4x (8 racing cars, bowling, 8 saucers, 8 golfers, then a Scribble Rush drawing; needs 55+ fps). Uses the real graphics chip through Vulkan when it can |
| `npm run test:e2e` | Playwright tests (`tests/*.spec.js`). Starts its own test relay on port 8788 (rooms close 8 s after the host leaves (long enough for a slow reload)) and Vite |

- Fully local play: run `npm run relay:dev` and `npm run dev`, then open `http://localhost:5173/host.html?relay=ws://localhost:8787`. The `?relay=` value is carried onto the QR code and invite links.
- Without `?relay=`, pages use the deployed relay from `web/js/config.js`.
- **Strike Night physics:** Rapier (`@dimforge/rapier3d-compat`) runs only on the host, fetched when bowling starts. The physics works in metres; the game state, constants and snapshots are in centimetres (`sim/lane-physics.js` converts). The gutters' cross-section (`sim/lane-shape.js`) is shared by the physics and the 3D view, so the ball rolls where it's drawn. Pin "clack" events carry how hard things hit, for the sounds; don't put teleported pins to sleep (their colliders go stale).
- **Strike Night 3D view:** `render3d/units.js` maps game centimetres to three.js metres (z is flipped: the pins are at negative z). The lanes are on layer 1, which the planar reflection camera skips, so the lacquer mirrors the pins and neon but not itself.
- **3D view:** world units are metres; one sim unit is `S` = 0.15 m (`render3d/util.js`). The 3D models and photos live in `web/public/assets/3d/` (credited in CREDITS.md). The host passes `alpha` (how far into the next physics step) to `frame()` so cars move smoothly between steps.
- Add `?debug` to `host.html` or `screen.html` for an FPS counter; on the host it also exposes the live race as `window.__couch.race` for poking at from the console or tests, and `window.__couch.quality`.
- **Lagoon Links:** a hole is a plan of tile letters in `holes.js` (the legend is at the top of `sim/course.js`); `tests/unit/lagoon-links.test.js` checks each one can be played in par. One tile is one metre in the 3D view, and the nine holes sit on the island in a 3×3 grid (`render3d/layout.js`). Moving parts follow the hole's own clock (`game.holeTime`), so the host, the screens and the bots' planner all agree where the spinner and the crabs are. The phone's aim is an angle in thousandths of a radian, 0 straight up the hole (north on the big screen), positive to the right.
- **Scribble Rush:** drawings are in paper units, 1000 × 625 (16:10), on every screen; `sim/ink.js` is the format (lines, fills, clear, undo) and `render/paper.js` draws it, so the phone, the TV, a remote screen and the gallery show the same picture. Ink messages are numbered (`q`): when the host sees a gap it ignores ink and asks the phone (status `rs`) to send `{r: 1}` and then everything still on its paper (`InkOutbox.resync`), and asks again every `INK_ASK_AGAIN` messages until it does. The word is never sent to guessers' phones or to remote screens before the reveal: they get blank tiles (`hint`, `len`) and the letters shown so far. Keyboard players can't draw, so the game sets `labels.keyboard: false` and the platform hides **Add keyboard player**. The phone layout works either way up.
- **Graphics quality:** the big screens switch to low graphics (resolution 1, a third of the particles, no neon glow) by themselves after about 3 seconds of frames slower than 20 ms (`render/quality.js`). The Graphics button picks high or low by hand, and that choice is remembered. Each game's renderer has `setLow(on)`; keep new effects inside its particle caps.
- Before a release, run the manual device checklist in `TESTING.md` (real phones, browsers, a TV, a hotspot, a far-away player) and fill in its results table.
- Real phone testing needs HTTPS (iPhones only share motion sensors with secure pages): run `npx cloudflared tunnel --url http://localhost:5173` and open the printed `https://….trycloudflare.com/host.html` address. It uses the deployed relay.
- Deploy the website: push to `main`. `.github/workflows/pages.yml` runs `npm ci && npm run build` and publishes `dist/`.
- Deploy the relay: `cd relay && npx wrangler deploy`. When `PROTOCOL` changes (`relay/src/protocol.js` and `web/js/config.js`), deploy the relay and the website together: the relay asks older pages to refresh.
- The relay's main module (`relay/src/index.js`) may only export the Worker handler and Durable Object classes; put helpers and constants in other modules (`protocol.js`).
- **The relay whitelists phone messages** (`cleanControllerMessage` in `relay/src/protocol.js`): it keeps only the types and fields it knows and drops the rest without a word. A new phone message or field needs a line there, a case in `tests/unit/relay-protocol.test.js`, and a relay deploy. Forgetting it once silently cut off the racing pedals and Saucer Sumo's DASH.
- **Phone layouts:** `play.js` picks one by the game's `controllerConfig().layout`: `wheel` (racing gamepad, `controller/wheel.js`), `bowl` (`controller/bowl.js`), `arena` (Saucer Sumo: drive area, tilt or 8-way pad, DASH and BRACE, `controller/arena.js`) `putt` (Lagoon Links: a map of the hole to aim on, `controller/hole-map.js`, and a pad to pull back, swing the phone through like a putter, or hold for a power meter, `controller/putt.js` and `controller/putt-stroke.js`) or `draw` (Scribble Rush: word cards, the drawer's paper and tools, the guess box or shout chips, `controller/draw.js`; the finger drawing in `controller/draw-pad.js` and the ink sending in `controller/ink-outbox.js`). A layout with `modes: false` has no control modes, so the Settings sheet hides that choice. A layout object has `name`, `enter()`, `leave()` and `onYou(msg)`; optionally `onOrientation`/`onMotion` (sensors), `calibrate`, `settingsChanged`, `relabel` (language change), `onBuzz(kind)` and a `settingsLegend` key for the Settings sheet.
- The Vite `base` is `./` (relative), so the same build works on GitHub Pages under `/couch-arcade/`, on `vite preview`, and on localhost.
