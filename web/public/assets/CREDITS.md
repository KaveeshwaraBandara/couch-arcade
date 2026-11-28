# Asset credits

Every image and sound in the game, where it came from, and its license.
Only CC0 (public domain) assets, CC-BY 4.0 assets with the credit below, or things we made ourselves are allowed (see CLAUDE.md).
`tools/prepare_assets.py` copies and converts the Kenney files listed here.

## Images

| File(s) | Source | Author | License | Changes |
|---|---|---|---|---|
| `cars/car_1.png` … `car_5.png` | [Racing Pack](https://kenney.nl/assets/racing-pack) (`PNG/Cars/car_red_1…5.png`), downloaded from [OpenGameArt](https://opengameart.org/content/racing-pack) | Kenney (kenney.nl) | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | None. The game repaints the orange body in each player's colour at runtime. |
| `track/grass.png` | Racing Pack, `PNG/Tiles/Grass/land_grass04.png` | Kenney | CC0 1.0 | None |
| `track/asphalt.png` | Racing Pack, `PNG/Tiles/Asphalt road/road_asphalt22.png` | Kenney | CC0 1.0 | None (tinted darker in code) |
| `track/tree_large.png`, `track/tree_small.png` | Racing Pack, `PNG/Objects/tree_large.png`, `tree_small.png` | Kenney | CC0 1.0 | None |
| `track/tires_red.png`, `track/tires_white.png` | Racing Pack, `PNG/Objects/tires_red.png`, `tires_white.png` | Kenney | CC0 1.0 | None |
| `track/cone.png` | Racing Pack, `PNG/Objects/cone_straight.png` | Kenney | CC0 1.0 | Renamed |
| `track/barrel_red.png`, `track/barrel_blue.png` | Racing Pack, `PNG/Objects/barrel_red.png`, `barrel_blue.png` | Kenney | CC0 1.0 | None |
| `fx/smoke.png` | [Particle Pack](https://kenney.nl/assets/particle-pack) (`PNG/smoke_04.png`), downloaded from [OpenGameArt](https://opengameart.org/content/particle-pack-80-sprites) | Kenney | CC0 1.0 | Brightness turned into transparency, trimmed, shrunk to 128 px |
| `fx/glow.png` | Particle Pack, `PNG/circle_05.png` | Kenney | CC0 1.0 | Same as above, 64 px |
| `fx/flame.png` | Particle Pack, `PNG/flame_05.png` | Kenney | CC0 1.0 | Same as above, 64 px |
| `fx/streak.png` | Particle Pack, `PNG/trace_01.png` | Kenney | CC0 1.0 | Same as above, 64 px |
| `fx/star.png` | Particle Pack, `PNG/star_04.png` | Kenney | CC0 1.0 | Same as above, 64 px |

## 3D (the realistic view)

| File(s) | Source | Author | License | Changes |
|---|---|---|---|---|
| `3d/concept-car.glb` | [Car Concept](https://github.com/KhronosGroup/glTF-Sample-Assets/tree/main/Models/CarConcept), Khronos glTF Sample Assets | Eric Chadwick, Darmstadt Graphics Group | [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/) | Shrunk with glTF-Transform (fewer triangles, quantized, WebP textures). The game hides the `License Plate` and `InteriorSteeringEmblem` parts (they show a logo) and repaints the body in each player's colour. |
| `3d/sky-sunset.hdr` | [Venice Sunset](https://polyhaven.com/a/venice_sunset) (1k), via the three.js examples | Greg Zaal, Poly Haven | [CC0 1.0](https://creativecommons.org/publicdomain/zero/1.0/) | None |
| `3d/sky-night.hdr` | [Moonless Golf](https://polyhaven.com/a/moonless_golf) (1k), via the three.js examples | Greg Zaal, Poly Haven | CC0 1.0 | None |
| `3d/water-normals.jpg` | `examples/textures/waternormals.jpg` from [three.js](https://github.com/mrdoob/three.js) | three.js authors | [MIT](https://github.com/mrdoob/three.js/blob/dev/LICENSE) | Renamed |

Everything else in the 3D world (asphalt, kerbs, grass, buildings, harbor, containers, cranes, trees, street lights, grandstand, smoke, rain) is drawn in code for this project (`web/js/render3d/`).

Strike Night's bowling centre (the lanes and their boards, gutters, pins, swirled balls, ball return, neon, the masking unit's artwork, the pinsetter, the score monitor and its STRIKE animation, the carpet and the seats) is drawn in code for this project too (`web/js/games/strike-night/render3d/`); the pin's shape follows the regulation ten-pin profile.

Saucer Sumo's sky arena (the dusk sky and its stars, the ringed planet, the sea of clouds, the floating islands, the hex tiles and their cracks, the engine under the arena and its beam, the saucers, their pilots, shields and name tags, the sparks and the "KO!" words) is drawn in code for this project too (`web/js/games/saucer-sumo/render3d/`). The sky and the clouds are small shaders written for it.

Lagoon Links' island (the sky, the sea and the lagoon water, the sand, the lawn, the palm trees and their swaying fronds, the shrubs and flowers, the rocks and stepping stones, the volcano and its smoke, the far islands), its nine holes (the felt, the wooden borders and stone walls, the bridge planks, the cups, flags and hole signs), the moving parts (the tiki spinner, the crabs, the rubber bumpers, the bamboo pipes), the golf balls with their dimples and printed numbers, and the splashes and confetti are drawn in code for this project too (`web/js/games/lagoon-links/render3d/`). Every texture (felt, sand, planks, stone, bark, leaves) is painted on a canvas by `render3d/textures.js`, and the water is a small shader written for it.

Scribble Rush's desk and lamp light, the sheet of paper with its grain and tape, the felt-tip lines and their colours, the pen, the paper confetti, the hint tiles and the clock are drawn in code for this project (`web/js/games/scribble-rush/render/`, `ui.js` and `web/css/scribble-rush.css`), and so are the phone's sketchbook and its tool icons (`web/js/controller/draw-pad.js`, `web/play.html`). Its English and Sinhala word lists (`web/js/games/scribble-rush/words.js`) were written for this project.

## Icons

`web/public/icons/*.png` and `favicon.svg` (steering wheel icons): drawn for this project (`tools/make_icons.py`).

`web/public/og-image.png` (link preview picture): made for this project by `tools/make-share-image.mjs` from the Kenney car sprites above and the game's own track map.

## Sounds

No sound files. Every sound (engine hum, bump, boost, lap chime, countdown beeps, victory jingle) is synthesized live with the Web Audio API in `web/js/render/audio.js`, written for this project. Strike Night's ball rumble, the crack of the ball meeting the pins, every pin knock (pitched and as loud as the physics says the hit was), the pinsetter and the strike fanfare are synthesized the same way in `web/js/games/strike-night/render/audio.js`. Saucer Sumo's hover hums, bumper clangs, dash whooshes, cracking and falling tiles, the referee's whistle and the winner's sting are synthesized in `web/js/games/saucer-sumo/render/audio.js`. Lagoon Links' putter tock, balls rolling over the felt, knocks off the borders, bumper boings, the cup's rattle and clunk, splashes, the hollow pipes, the waves and the marimba notes between holes are synthesized in `web/js/games/lagoon-links/render/audio.js`. Scribble Rush's felt-tip scratch on paper, the pop of each guess, the got-it chime, the close buzz, the ticking clock and the xylophone stings are synthesized in `web/js/games/scribble-rush/render/audio.js`.

## Fonts

Loaded from Google Fonts (not stored in this project), both under the [SIL Open Font License 1.1](https://openfontlicense.org):

- **Bricolage Grotesque** by Mathieu Triay: headings, the room code and the Strike Night sign.
- **Atkinson Hyperlegible** by the Braille Institute of America: body text, made to be easy to read.

## Code libraries

| Library | Used for | License |
|---|---|---|
| [PixiJS](https://pixijs.com) 8.23.0 | drawing the games in 2D (WebGL) | MIT |
| [three.js](https://threejs.org) 0.170.0 | the realistic 3D views of Tilt Racers, Strike Night, Saucer Sumo and Lagoon Links | MIT |
| [Rapier](https://rapier.rs) (`@dimforge/rapier3d-compat`) 0.19.3 by Dimforge | Strike Night's ball and pin physics (loaded only by the big screen, only when bowling) | Apache-2.0 |
| [qrcode-generator](https://github.com/kazuhikoarase/qrcode-generator) 2.0.4 by Kazuhiko Arase | the QR codes | MIT |
| [Vite](https://vite.dev) 8.4.0 (build only) | building the website | MIT |
| [Playwright](https://playwright.dev) 1.65.1 (tests only) | browser tests, screenshots | Apache-2.0 |
| [Wrangler](https://developers.cloudflare.com/workers/wrangler/) 4.40.0 (relay only) | running and deploying the relay | MIT or Apache-2.0 |
| [Lighthouse](https://github.com/GoogleChrome/lighthouse) 13.6.0 (checks only, run with npx) | accessibility checks | Apache-2.0 |

## Screenshots

`docs/screenshots/*.jpg`, `docs/strike-night.gif`, `docs/saucer-sumo.gif`, `docs/lagoon-links.gif` and `docs/scribble-rush.gif` (in the README) are captures of the game, made with `tools/screenshots.mjs`. The lighthouse in Scribble Rush's pictures was drawn for them in code (`tools/sketch.mjs`). They show the Kenney cars and tiles listed above and art made in code.

## Made in code

No image file: the asphalt grain texture (`web/js/render/textures.js`), kerbs, start line, skid marks and confetti (`web/js/render/`).

Strike Night has no image files at all: the lane, pins, balls, neon lines, sign and confetti are drawn in code for this project (`web/js/games/strike-night/render/`).

Saucer Sumo has no image files either: its 2D view, the saucer icons on the results and every texture in its 3D view are drawn in code (`web/js/games/saucer-sumo/render/` and `render3d/`). Neither has Lagoon Links: its 2D view, the golf ball icons on the results, the phone's map of the hole and every texture in its 3D view are drawn in code (`web/js/games/lagoon-links/render/`, `render3d/` and `web/js/controller/hole-map.js`). Nor has Scribble Rush: the desk's wood and the paper's grain are painted on canvases in `render/view.js`.

## Menu pictures

- `menu/racers-sunset.webp`, `menu/racers-night.webp`, `menu/strike-night.webp`, `menu/saucer-sumo.webp`, `menu/lagoon-links.webp`, `menu/scribble-rush.webp`: screenshots of our own games (made by us), so they share the licences of what they show (the concept car above is CC-BY 4.0; the bowling centre, the sky arena, the golf island and the desk with its drawing are made in code).
