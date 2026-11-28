# Couch Arcade

Any screen is the console, every phone is a controller.

![Strike Night: a ball rolls down a neon bowling lane and knocks all ten pins down for a strike](docs/strike-night.gif)

Open Couch Arcade on a laptop or TV, scan the QR code with your phones, and play. Friends far away can play too: they open the game on their own screen and join with their own phone. Free, no app to install, no accounts.

## Games

- **Tilt Racers** (1–8 players): realistic 3D racing around Sunset Harbor, a harbor city with cranes, boats and a grandstand. Turn the phone sideways and it becomes a gamepad: GAS and BRAKE under the right thumb, DRIFT and BOOST beside them, and a touch stick (or tilt) to steer. Three tracks, sunset, day or night, rain, split screen for up to four people on one TV, and computer drivers fill empty grid slots. The classic top-down 2D view is still one click away.
- **Strike Night** (1–6 players): ten-pin bowling in a neon bowling centre, in 3D. Players take turns: drag the little lane on your phone to line up, then hold the pad, swing the phone like a bowling arm and let go. The harder the swing, the faster the ball; twist your wrist as you let go to hook it. No motion sensor (or prefer your thumb)? Flick up the pad instead, curving the swipe to hook. Real ball and pin physics, ten frames with real scoring, or a quick five-frame game.
- **Saucer Sumo** (1–8 players): bumper saucers on a hexagon arena floating above the clouds at dusk. Drive with the stick on your phone (or tilt it, or use an 8-way pad), ram the others off the edge, tap **DASH** for a burst that hits hard, and hold **BRACE** to dig in when someone charges you. After 24 seconds the arena starts falling away from the outside in, so every round ends with a showdown in the middle. The last saucer floating wins the round; first to 3 round wins (or 2, or 5) takes the game. Computer players in three skill levels fill the arena.
- **Lagoon Links** (1–8 players): 3D mini golf on a tropical island with a smoking volcano, palm trees and a lagoon. Nine holes, each with its own idea: a dogleg, rubber bumpers, a spinning tiki gate, a bridge over the lagoon, a climb up to a raised green, crabs scuttling across the fairway, a bamboo pipe that shoots the ball to the far side, a switchback with a sand trap, and a finale up two ramps over the water to the top of the volcano green. Everyone putts at once, so nobody waits for a turn. On the phone you get a map of the hole: point where to aim (the dashed line shows the first bounce), then pull back on the pad and let go, or hold it and swing the phone through like a putter. Each hole has a clock (90 or 60 seconds, or none), a ball still out after six putts is picked up, and a scorecard after every hole marks the birdies and eagles. Fewest strokes wins.
- **Scribble Rush** (2–8 players): draw and guess. Each turn one player is offered three words (easy, medium and hard) on their phone, picks one and draws it with their finger, while the drawing appears on the big screen line by line, felt-tip by felt-tip. Everyone else types guesses on their phones: the quicker you get it, the more you score, and a near miss tells you you're close. Felt-tip pens in twelve colours and four sizes, an eraser, a paint bucket, undo and clear. The word's letters show as blank tiles, and a letter or two turns over as the clock runs down. On one couch, switch to shouting: everyone calls out their guesses and the drawer taps whoever said it first. Words in English or Sinhala. At the end, a gallery of every drawing.

![Saucer Sumo: six saucers fight on a hexagon arena above the clouds while the outer ring of tiles glows red and falls away](docs/saucer-sumo.gif)

![Lagoon Links: the camera glides over the tiki spinner hole to the flag, then six numbered golf balls roll up the fairway at once](docs/lagoon-links.gif)

![Scribble Rush: a lighthouse is drawn line by line on the paper on the big screen and coloured in with the paint bucket, while the guesses come in on the right and one player gets it](docs/scribble-rush.gif)

The host picks the game in the lobby (or opens `host.html?game=strike-night`, `host.html?game=saucer-sumo`, `host.html?game=lagoon-links` or `host.html?game=scribble-rush`), and every phone switches its controls to match.

| | |
|---|---|
| ![Tilt Racers: eight cars racing, each with a numbered name tag, and the race order on the left](docs/screenshots/racing.jpg) | ![Strike Night: pins flying after a strike, with the score sheet across the top](docs/screenshots/bowling-strike.jpg) |
| ![The lobby on the big screen: QR code, room code, game picker, three players and the track vote](docs/screenshots/lobby.jpg) | ![The home page: "Any screen is the console. Every phone is a controller." next to a live race](docs/screenshots/home.jpg) |
| ![A phone as a steering wheel, with a BOOST button and the player's place](docs/screenshots/phone-wheel.jpg) | ![A phone as a bowling pad: aim arrows, a big HOLD pad and three curve buttons](docs/screenshots/phone-bowl.jpg) |
| ![Saucer Sumo: six numbered saucers on the hexagon arena, with the round wins on the left](docs/screenshots/sumo-fight.jpg) | ![A phone as the Saucer Sumo gamepad: a drive area on the left, BRACE and a big DASH button on the right](docs/screenshots/phone-arena.jpg) |
| ![Lagoon Links: numbered golf balls rolling toward the cup on an island hole, with the strokes on the left](docs/screenshots/golf-play.jpg) | ![A phone as the putter: a map of the hole with a dashed aim line on the left, and a PULL BACK pad on the right](docs/screenshots/phone-putt.jpg) |
| ![Scribble Rush: a half-drawn lighthouse on the paper on the big screen, the scores on the left, the word as blank tiles above and the guesses on the right](docs/screenshots/draw-play.jpg) | ![A phone as the sketchbook: the paper in the middle, the word to draw above it, and felt-tip colours, pen sizes, eraser, paint bucket and undo beside it](docs/screenshots/phone-draw.jpg) |

## Features

- **Phones are the controllers.** Scan a QR code and play in the browser: iPhone Safari, Android Chrome, Samsung Internet. Racing uses a sideways console-style gamepad (GAS, BRAKE, DRIFT, BOOST, item and camera buttons, a touch stick or tilt steering, optional automatic gas for younger players), bowling uses a little lane to drag across and a pad to swing (wrist twist hooks), flick or press, Saucer Sumo uses a drive area that follows your thumb (or tilt, or an 8-way pad) with DASH and BRACE buttons that show their recharge, and Lagoon Links shows a map of the hole to aim on and a pad to putt with (pull back, swing the phone like a putter, or a power meter), and Scribble Rush turns the phone into a sketchbook for the drawer (felt-tips, eraser, paint bucket, undo) and a guessing pad for everyone else. Left-handed layout, and vibration (or a flash of the screen edge on iPhones).
- **Five games.** Tilt Racers: three tracks (one with a bridge), drifting with mini-boosts, slipstreaming, items (rocket, oil, shield, magnet), computer drivers in three skill levels, optional catch-up, and best laps remembered on each computer. Strike Night: a 3D bowling centre with glossy lanes that mirror the pins and neon, regulation pins that tumble, fly and bounce off the kickbacks (Rapier physics), a working pinsetter, a TV-style camera that rides the ball to the pins and cuts to the score monitor for a strike, standard ten-frame scoring or a quick five-frame game. Saucer Sumo: hovering bumper saucers with real momentum (a dash hits harder, a braced saucer barely moves), an arena that cracks, glows red and drops ring by ring, knock-outs credited to whoever pushed you, a camera that closes in as fewer saucers are left, and computer players that circle round to push you outward, brace when you dash at them and back away from crumbling tiles. Lagoon Links: ball physics that roll the ball up ramps and over humps, bank it off wooden borders and rubber bumpers, rattle a fast ball over the cup's lip, and sink it in the water (one stroke penalty, back to where you putted from); moving parts that run on the hole's clock, so the same putt at the same moment always plays the same; a camera that flies over each hole before you play it and frames every ball while you do; and computer golfers in three skill levels that read the slopes and walls. Scribble Rush: lines drawn on the phone reach the big screen ten times a second and are laid down smoothly in between, so they flow onto the paper the way they were drawn; every screen draws on the same paper, so a remote screen and the gallery look the same as the TV; guesses forgive what phones do (capitals, extra spaces, hyphens, plurals, "is it a kite?", and the joiner some Sinhala keyboards put inside letters); a lost bit of drawing is noticed and sent again; and 230 English and 188 Sinhala words, sorted by how hard they are to draw.
- **A lobby for everyone.** Pick the game, a colour (and car), vote for the track, tap READY; the game starts when every phone is ready. Up to 8 phones per room, plus keyboard players on the big screen.
- **Far-away friends.** An invite link opens the game on their own screen, a fraction of a second behind and smooth, and they join with their own phone.
- **Hard to break.** Phones reconnect by themselves; reload the big screen mid-game and everyone carries on; clear messages when the server can't be reached, a room is full or closed, the host drops out, or a browser is too old.
- **Accessible.** Colour-blind-safe player colours, each with a player number; captions for sound cues; labels for screen readers; no screen shake for people who ask for reduced motion; the home page and phone controller in English and Sinhala.
- **Realistic and smooth.** A three.js 3D world with real-time shadows, reflections from a sky photo, bloom, rain and night lights; cars move smoothly between physics steps, and graphics drop to low by themselves on slower screens. The home page is a console-style title menu that works with arrow keys and TV remotes.
- **Music made in code.** A relaxed loop in the menus and lobby and a driving track in races that builds on the final lap, all synthesized in the browser (no audio files). The Music button turns it off.
- **Free to run.** GitHub Pages and the Cloudflare Workers free plan, with every message counted against the daily budget. All art is CC0, CC-BY 4.0 with credit (the 3D concept car) or made in code, with no real car brands, and every sound is synthesized ([credits](web/public/assets/CREDITS.md)).

Everything runs on free plans: the website on **GitHub Pages**, and a tiny relay that connects phones and screens on **Cloudflare Workers**.

## How it works

```
 phone (controller) ──┐                       ┌── laptop (host: runs the game)
 phone (controller) ──┼──  Cloudflare relay  ─┤
 far-away phone ──────┘   (one room per code) └── far-away laptop (remote screen)
```

- **host.html**: the big screen. Makes a room code and QR code, runs the game, and (only while someone far away is watching) sends the picture to remote screens 15 times a second.
- **play.html**: the phone controller. It shows the controls the game asks for: a sideways racing gamepad, or a lane-and-pad bowling controller (swing, flick or buttons), or an arena gamepad (drive area, tilt or 8-way pad, with DASH and BRACE). Falls back to the touch stick when a phone has no motion sensor.
- **screen.html**: a remote screen for friends who are far away. It shows the host's game live (about a tenth of a second behind, so it stays smooth on a bumpy connection) and its own QR code, so they can join with their phone.
- **relay/**: a Cloudflare Worker with one Durable Object per room that passes messages between all of them.

```
couch-arcade/
├── web/                  the website (built by Vite, published to GitHub Pages)
│   ├── index.html        home page: a game-style menu to host, join or watch
│   ├── host.html         laptop screen
│   ├── play.html         phone controller
│   ├── screen.html       remote screen
│   ├── css/              styles (style.css imports the rest)
│   ├── js/
│   │   ├── config.js     ← put your relay address here
│   │   ├── net.js        connection to the relay, auto reconnect
│   │   ├── host.js / play.js / screen.js   the platform: rooms, lobby, phones, main loop
│   │   ├── games/        one folder per game, plus the list (games/index.js says what a game provides)
│   │   │   ├── tilt-racers/   plugs the racing game into the platform
│   │   │   ├── strike-night/  the bowling game: its rules, physics, drawing and sounds
│   │   │   ├── saucer-sumo/   the saucer arena game: its rules, computer players, drawing and sounds
│   │   │   ├── lagoon-links/  the mini golf game: its nine holes, ball physics, computer golfers, drawing and sounds
│   │   │   └── scribble-rush/ the draw-and-guess game: its rules, word lists, guess checking, the paper and sounds
│   │   ├── sim/          Tilt Racers' simulation (no drawing): physics, laps, items, bots
│   │   ├── render/       Tilt Racers' 2D drawing, the shared sound engine and the music
│   │   ├── render3d/     Tilt Racers' 3D world (three.js): track, scenery, cars, cameras, effects
│   │   └── controller/   the phone's controls: racing gamepad, bowling pad, arena gamepad, putter, sketchbook, motion sensors
│   └── public/           static files copied into the build as-is
├── relay/                the Cloudflare relay (its own package.json)
├── tests/                Playwright tests (tests/unit/: Node tests for the game logic)
├── tools/                performance check, Lighthouse check, screenshots, icon and asset scripts
├── docs/                 the README's screenshots and GIF
├── TESTING.md            the checklist for testing on real phones, browsers and TVs
├── LICENSE               MIT
├── vite.config.js        build settings (one entry per page)
├── CLAUDE.md             project rules for Claude Code sessions
└── .github/workflows/pages.yml   builds the site and publishes dist/ to GitHub Pages
```

## Set it up (about 15 minutes)

You need: a GitHub account, a Cloudflare account, and [Node.js](https://nodejs.org) (the LTS version) on your laptop.

### 1. Get the code onto your laptop

Either unzip `couch-arcade.zip` and open a terminal in the `couch-arcade` folder, or clone the bundle file:

```bash
git clone couch-arcade.bundle couch-arcade
cd couch-arcade
```

### 2. Make the commits yours

The commits were made with a placeholder author. Put your own name and the email you use on GitHub on them:

```bash
git config user.name "Your Name"
git config user.email "you@example.com"
git rebase --root --exec "git commit --amend --no-edit --reset-author"
```

Tip: to keep your email private, use the "noreply" address from GitHub → Settings → Emails.

### 3. Put the relay online (Cloudflare)

```bash
cd relay
npm install
npx wrangler login      # opens the browser, log in to Cloudflare and click Allow
npx wrangler deploy
```

The first time, Cloudflare may ask you to pick a `workers.dev` subdomain. At the end it prints an address like:

```
https://couch-arcade-relay.your-name.workers.dev
```

Open that address in a browser. It should say **Couch Arcade relay is running.**

### 4. Point the game at your relay

Open `web/js/config.js` and replace the address, changing `https://` to `wss://`:

```js
export const RELAY_URL = "wss://couch-arcade-relay.your-name.workers.dev";
```

Then commit it:

```bash
cd ..
git add web/js/config.js
git commit -m "Point the game at my Cloudflare relay"
```

### 5. Put the website online (GitHub Pages)

The workflow in `.github/workflows/pages.yml` installs the packages, runs `npm run build` and publishes the `dist/` folder.


1. On GitHub, click **New repository**. Name it `couch-arcade`, choose **Public**, and don't add a README or license (the code already has them).
2. Push the code:
   ```bash
   git remote remove origin   # only if you cloned from the .bundle file; ignore an error here
   git remote add origin https://github.com/YOUR-USERNAME/couch-arcade.git
   git push -u origin main
   ```
3. In the repo on GitHub, go to **Settings → Pages**, and under **Build and deployment → Source** pick **GitHub Actions**.
4. Go to the **Actions** tab. If the "Deploy site to GitHub Pages" run failed because Pages wasn't turned on yet, open it and click **Re-run all jobs**.
5. After about a minute the game is live at `https://YOUR-USERNAME.github.io/couch-arcade/`.

### 6. Play

1. On the laptop, open `https://YOUR-USERNAME.github.io/couch-arcade/` and click **Start a room**.
2. Scan the QR code with your phone, type a name and tap **Start**. On iPhone, tap **Allow** when it asks about motion.
3. Pick a game in the lobby, then a colour (and a car for racing) on your phone, and tap **READY**. The game starts once every phone is ready, or when the host clicks **Start**.
4. **Tilt Racers:** turn the phone sideways. Hold **GAS** with your right thumb, **BRAKE** to slow down (hold it when stopped to reverse), and steer with the stick under your left thumb (or pick tilt in Settings). Hold **DRIFT** through corners and let go for a boost; tap **BOOST** when it's charged, and the item button fires what you picked up. **CAM** switches between chase, far and hood cameras. First to finish 3 laps wins. The lobby's View, Time of day, Weather and Split screen menus change the look.
5. **Strike Night:** when it's your turn, drag your thumb across the little lane on the left to line up (◀ ▶ move one board), then bowl with the pad on the right. **Swing:** hold the pad, swing your arm like bowling and let go; twist your wrist as you let go to hook the ball. **Flick:** swipe up the pad, faster for a faster ball, bending the end of the swipe to hook. **Buttons:** hold the pad and let go when the power bar is full, and pick the hook with the three buttons. Choose in Settings → Bowl with.
6. **Saucer Sumo:** turn the phone sideways. Put your left thumb down anywhere on the drive area and slide it the way you want to go (up is away from you on the big screen). Tap **DASH** for a burst of speed; its ring fills back up in two seconds. Hold **BRACE** to make your saucer heavy and hard to push while the bar lasts. Stay on the arena: the outer tiles glow red, then fall. Prefer tilting the phone, or an 8-way pad? Choose in Settings → Drive with.
7. **Lagoon Links:** turn the phone sideways. When your ball has stopped, it's your putt: touch the map of the hole where you want to aim (the dashed line shows where the ball heads and its first bounce), and fine-tune with ◀ ▶. Then putt with the pad on the right. **Pull back:** press the pad, drag down and let go; the further you pull, the harder (the pad shows about how far that rolls). **Swing the phone:** hold the pad, take the phone back and swing it through like a putter. **Power meter:** hold the pad and let go when the bar is where you want it. Choose in Settings → Putt with.
8. **Scribble Rush:** hold the phone either way up. When it's your turn to draw, pick one of the three words (harder ones score more for everyone), then draw it on the paper with your finger. Pick a colour and a pen size beside the paper; the eraser rubs out, the paint bucket fills the shape you tap, **Undo** takes back the last line and **Clear** starts again. When someone else is drawing, type what you think it is and tap **Guess** (or press Enter): wrong guesses are crossed out, and "close!" means a letter or two off. Quick guesses score most, and the drawer scores for everyone who gets it. In the lobby's Guesses menu, **Shouted out loud** is for one couch: nobody types, you shout, and the drawer taps the name of whoever got it first.

**Playing with someone far away:** on the laptop lobby, click **Copy invite link** and send it to them. They open it on their own laptop or tablet, then scan the QR code on *their* screen with their phone.

**No phones handy?** Click **Add keyboard player** in the lobby. Racing: Keys 1 steers with ← →, ↑ boosts and ↓ uses an item; Keys 2 uses A, D, W and S; C switches the camera. Bowling: ← → aim, hold ↑ and let go to bowl (hold ← or → as you let go to curve); Keys 2 uses A, D and W. Saucer Sumo: Keys 1 drives with the arrows, dashes with right Shift (or /) and braces with . (or right Ctrl); Keys 2 drives with W, A, S and D, dashes with Q (or left Shift) and braces with E (or Z). Lagoon Links: Keys 1 aims with ← → (hold ↓ to aim finely), holds ↑ while the power swings and lets go to putt; Keys 2 uses A, D, S and W. Scribble Rush needs a phone each (to draw on), so keyboard players sit it out.

### 7. Optional: count visits (free, no cookies)

Cloudflare Web Analytics is free and doesn't use cookies. In the Cloudflare dashboard go to **Analytics & Logs → Web Analytics → Add a site**, enter your GitHub Pages address, and copy the token from the snippet it shows. Paste it into `ANALYTICS_TOKEN` in `web/js/config.js`, commit and push. The home page's privacy note mentions analytics only while a token is set. It never runs on `localhost` or for browsers that send "Do Not Track".

## Develop on your own laptop

You need [Node.js](https://nodejs.org) 22 or newer. Once, in the `couch-arcade` folder:

```bash
npm run setup     # installs the website packages, the relay packages and the test browser
```

Then, in two terminals:

```bash
npm run relay:dev   # terminal 1: local relay on http://localhost:8787
npm run dev         # terminal 2: website on http://localhost:5173
```

Open `http://localhost:5173/host.html?relay=ws://localhost:8787` to play against the local relay. The `?relay=` part is copied onto the QR code and invite links, so phones and remote screens use the same relay. Use keyboard players, or open the join link in another browser window.

Other commands:

| Command | What it does |
|---|---|
| `npm run build` | Makes the production site in `dist/` |
| `npm run preview` | Serves `dist/` on http://localhost:4173 to check the build |
| `npm test` | Runs the unit tests, then the Playwright tests (they start a test relay and the website by themselves) |
| `npm run test:unit` | Only the Node unit tests for the game logic (fast, no browser) |
| `npm run lighthouse` | Builds, then checks every page with Lighthouse (accessibility and best practices) |
| `npm run perf` | Builds, then measures how much each page downloads and how smoothly the host runs on a CPU slowed down 4x |
| `npm run screenshots` | Retakes the README's screenshots and GIF (with `npm run relay:dev` and `npm run dev` running; needs ffmpeg) |

### Test on a real phone

iPhones only share tilt sensors with secure (`https://`) pages, so `http://localhost` won't work for phone tests. With `npm run dev` running, open a free temporary tunnel in another terminal (no Cloudflare login needed):

```bash
npx cloudflared tunnel --url http://localhost:5173
```

It prints an address like `https://something-random.trycloudflare.com`. Open `https://something-random.trycloudflare.com/host.html` on the laptop and scan the QR code with your phone. Leave out `?relay=` here: phones can't reach the relay on your laptop, so the tunnel setup uses your deployed relay from `web/js/config.js`.

### Before a release

`npm test` covers the game logic and every page in a headless browser. What only real devices can show (how tilting and swinging feel, the iPhone motion prompt, vibration, TV browsers, mobile networks, far-away players) is in the checklist in [TESTING.md](TESTING.md).

## Free plan limits and the message budget

- **GitHub Pages**: free for public repositories.
- **Cloudflare Workers + Durable Objects (free plan)**: 100,000 Durable Object requests a day. Every message a phone, the host or a remote screen *sends to* the relay counts as 1/20 of a request (messages the relay sends out are free), so the budget is about **2 million incoming messages a day**. Limits reset at midnight UTC; going over makes the relay stop answering until then. It never charges you. (Figures from Cloudflare's pricing page, Nov 2026; check it if in doubt.)

### What each part sends

| Who | Message | How often |
|---|---|---|
| Phone | steering and the GAS, BRAKE, DRIFT buttons | only during the countdown and race, only when something changes (at most 20 a second), plus 2 a second when held still |
| Phone | camera button | one per tap |
| Phone | ping | every 2 seconds |
| Host | status to each phone | 2 a second per phone during the race; otherwise only when something changes |
| Host | answer to each phone's ping | every 2 seconds per phone |
| Host | bump/boost/lap buzzes | a few a second at most |
| Host | snapshots for remote screens | 15 a second, **only while at least one remote screen is connected** |
| Host, each remote screen | ping to the relay | every 2 seconds |
| Phone (Strike Night) | aim | only while dragging the little lane or holding ◀ ▶ on your turn, when it changes, at most 10 a second |
| Phone (Strike Night) | throw | one per ball |
| Host (Strike Night) | status to each phone | only when the turn's phase changes (about 4 per ball), instead of 2 a second |
| Phone (Saucer Sumo) | drive, DASH and BRACE | like racing: only during the countdown and a round, only when something changes (at most 20 a second), plus 2 a second when held still; a DASH tap is one message |
| Host (Saucer Sumo) | status to each phone | 2 a second per phone during a round (still in, round wins, knock-outs), plus one when a round ends |
| Phone (Lagoon Links) | aim | only on your putt while you aim on the map or hold ◀ ▶, when it changes, at most 10 a second |
| Phone (Lagoon Links) | putt | one per putt |
| Host (Lagoon Links) | status to each phone | only when something happens to your ball (putted, stopped, holed, in the water) or the hole changes, about 3 per putt |
| Phone (Scribble Rush) | ink (the drawing) | only the drawer, only while the finger moves (or an undo, fill or clear), at most 10 a second; 20 a second for a moment if some was lost and is being sent again |
| Phone (Scribble Rush) | guess | at most one every 0.7 seconds, only while typing guesses |
| Phone (Scribble Rush) | word choice, tapping who got it (shout mode) | one per turn, one per tap |
| Host (Scribble Rush) | status to each phone | only when something happens (a guess, someone gets it, a letter shows, the turn changes), not on a clock |

### How long that lasts (estimates)

These assume racing phones send about 12 steering messages a second on average (they send nothing extra while held still) and the worst case is every phone at the 20-a-second cap the whole time.

| Setup | Messages a second | Racing time per day |
|---|---|---|
| Host + 4 phones, all on one couch | about 63 | about **9 hours** (worst case about 6) |
| Host + 4 phones + 2 far-away screens | about 79 | about **7 hours** |
| Host + 4 phones waiting in the lobby | about 5 | over 100 hours |
| Host + 4 phones bowling | about 10 | about **55 hours** |
| Host + 4 phones bowling + 2 far-away screens | about 26 | about **21 hours** |
| Host + 4 phones in Saucer Sumo | about 60 | about **9 hours** (the breaks between rounds send almost nothing) |
| Host + 4 phones in Lagoon Links | about 12 | about **45 hours** (aiming is the busiest part, and only on your putt) |
| Host + 4 phones in Scribble Rush | about 12 | about **45 hours** (only the drawer's moving finger sends much) |

Check real usage any time in the Cloudflare dashboard under **Workers & Pages → couch-arcade-relay**, or open `https://<your relay>/stats` to see how many rooms are open right now (it shows only a number).

If you change a message rate, update this table and the one in `CLAUDE.md`.

### Deploying relay changes

The pages and the relay share a message format version (`PROTOCOL` in `web/js/config.js` and `relay/src/protocol.js`). When it changes, deploy both together: `cd relay && npx wrangler deploy`, then push to `main`. Pages older than the relay show "Please refresh" instead of misbehaving. This version also adds a second Durable Object (`Stats`); `wrangler deploy` applies its migration automatically.

The relay also checks every phone message and drops fields it doesn't know (`cleanControllerMessage` in `relay/src/protocol.js`). When a game sends something new from the phone, add it there and redeploy the relay, or the big screen never sees it.

## Adding a game

Each game is a folder in `web/js/games/` that plugs into the shared platform (rooms, lobby, phones, remote screens). `web/js/games/index.js` lists what a game module provides; Strike Night (`web/js/games/strike-night/`), Saucer Sumo (`web/js/games/saucer-sumo/`), Lagoon Links (`web/js/games/lagoon-links/`) and Scribble Rush (`web/js/games/scribble-rush/`) are complete examples. Add the new game to `GAMES` in `games/index.js` and to `CATALOG` in `games/catalog.js`.

Ideas for next games: fishing (flick to cast, reel by circling the phone), sword duels (shake and slash), or air drums.

## License

The code is under the [MIT License](LICENSE). The art and sounds are CC0 or made for this project; [CREDITS.md](web/public/assets/CREDITS.md) lists every one, with the fonts and libraries.
