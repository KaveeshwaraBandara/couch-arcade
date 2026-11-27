# Couch Arcade · Tilt Racers

Any screen is the console, every phone is a controller.

Open the game on a laptop, scan the QR code with your phones, and tilt them like steering wheels to race. Friends far away can play too: they open the race on their own screen and join with their own phone.

Everything runs on free plans: the website on **GitHub Pages**, and a tiny relay that connects phones and screens on **Cloudflare Workers**.

## How it works

```
 phone (controller) ──┐                       ┌── laptop (host: runs the race)
 phone (controller) ──┼──  Cloudflare relay  ─┤
 far-away phone ──────┘   (one room per code) └── far-away laptop (remote screen)
```

- **host.html**: the big screen. Makes a room code and QR code, runs the race, and sends the picture to remote screens 15 times a second.
- **play.html**: the phone controller. Tilt to steer, tap BOOST. Falls back to arrow buttons when a phone has no tilt sensor.
- **screen.html**: a remote screen for friends who are far away. It shows the host's race live and its own QR code, so they can join with their phone.
- **relay/**: a Cloudflare Worker with one Durable Object per room that passes messages between all of them.

```
couch-arcade/
├── web/                  the website (built by Vite, published to GitHub Pages)
│   ├── index.html        home page: host, join or watch
│   ├── host.html         laptop screen
│   ├── play.html         phone controller
│   ├── screen.html       remote screen
│   ├── css/style.css
│   ├── js/
│   │   ├── config.js     ← put your relay address here
│   │   ├── net.js        connection to the relay, auto reconnect
│   │   ├── race.js       track, car physics, laps, drawing
│   │   ├── ui.js         QR code, player list, HUD, results
│   │   ├── host.js / play.js / screen.js
│   └── public/           static files copied into the build as-is
├── relay/                the Cloudflare relay (its own package.json)
├── tests/                Playwright tests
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
3. Hold the phone sideways and tilt it like a steering wheel. Tap **BOOST** to go fast (it recharges in 4 seconds).
4. Anyone can tap **Start race**, on the laptop or on a phone. First to finish 3 laps wins.

**Playing with someone far away:** on the laptop lobby, click **Copy invite link** and send it to them. They open it on their own laptop or tablet, then scan the QR code on *their* screen with their phone.

**No phones handy?** Click **Add keyboard player** in the lobby. Keys 1 uses the arrow keys (up to boost), Keys 2 uses A, D and W.

## Develop on your own laptop

You need [Node.js](https://nodejs.org) 20.11 or newer. Once, in the `couch-arcade` folder:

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
| `npm test` | Runs the Playwright smoke test (it starts the relay and the website by itself) |

### Test on a real phone

iPhones only share tilt sensors with secure (`https://`) pages, so `http://localhost` won't work for phone tests. With `npm run dev` running, open a free temporary tunnel in another terminal (no Cloudflare login needed):

```bash
npx cloudflared tunnel --url http://localhost:5173
```

It prints an address like `https://something-random.trycloudflare.com`. Open `https://something-random.trycloudflare.com/host.html` on the laptop and scan the QR code with your phone. Leave out `?relay=` here: phones can't reach the relay on your laptop, so the tunnel setup uses your deployed relay from `web/js/config.js`.

## Free plan limits

- **GitHub Pages**: free for public repositories.
- **Cloudflare Workers + Durable Objects**: free plan with daily limits on requests and messages. Phones only send when the steering changes (at most 15 times a second), and the host sends the picture 15 times a second only to remote screens, which keeps usage low. Check usage any time in the Cloudflare dashboard under **Workers & Pages**. If you go over, the relay stops answering until the next day; it doesn't charge you on the free plan.

## Ideas for next games

The relay and controller code are generic, so new games can reuse them: bowling (swing the phone), fishing (flick to cast), sword duels (shake), or air drums.
