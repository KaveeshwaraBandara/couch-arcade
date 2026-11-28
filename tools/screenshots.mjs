// Takes the README's screenshots and its GIF (docs/), from the game running locally.
//
//   npm run relay:dev     (terminal 1)
//   npm run dev           (terminal 2)
//   npm run screenshots   (terminal 3)
//
// Phones are pretend ones (Playwright pages); the bowling shots use a fixed random seed so the
// ball always ends in a strike. Needs ffmpeg for the GIF, which is filmed frame by frame on a clock
// the tool moves itself, so it's smooth even on a computer that can't draw the 3D view at 60 fps.
// CHROME=/path/to/chrome picks the browser; SOFTWARE_GL=1 draws without a graphics chip (and keeps
// high graphics on, which a slow software chip would otherwise switch off); ONLY=racing, ONLY=bowling,
// ONLY=sumo, ONLY=golf or ONLY=draw takes only that game's pictures (racing includes the home page).
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { lighthouse, inkMessages } from "./sketch.mjs";

const BASE = process.env.BASE ?? "http://localhost:5173";
const RELAY = process.env.RELAY ?? "ws://localhost:8787";
const OUT = "docs/screenshots";
const STRIKE = { seed: 1, aim: 12, speed: 70, curve: -30 }; // found by trying throws with the physics (see the sim)
mkdirSync(OUT, { recursive: true });

const GPU = process.env.SOFTWARE_GL
  ? ["--use-gl=angle", "--use-angle=swiftshader", "--enable-unsafe-swiftshader", "--ignore-gpu-blocklist"]
  : ["--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan"];
const browser = await chromium.launch({ args: GPU, executablePath: process.env.CHROME || undefined });
const PHONE = { viewport: { width: 844, height: 390 }, hasTouch: true, isMobile: true, deviceScaleFactor: 1, permissions: ["accelerometer", "gyroscope", "magnetometer"] };
const shot = (page, name) => page.screenshot({ path: `${OUT}/${name}.jpg`, type: "jpeg", quality: 82 });

async function page(options) {
  const context = await browser.newContext(options);
  if (process.env.SOFTWARE_GL) await context.addInitScript(highGraphics);
  return context.newPage();
}
function highGraphics() {
  try { localStorage.setItem("ca-graphics", "high"); } catch {}
}

async function host(query) {
  const p = await page({ viewport: { width: 1280, height: 720 } });
  await p.goto(`${BASE}/host.html?relay=${RELAY}&debug${query}`);
  await p.addStyleTag({ content: ".fps { display: none !important; }" }); // ?debug's frame counter
  await p.mouse.click(4, 4); // a click turns the sound on, so its hint goes away
  await p.waitForTimeout(1500);
  return [p, (await p.locator("#room-code").textContent()).trim()];
}

// A phone that joins, picks a colour and (if `tilt`) keeps sending a held-sideways pose.
async function phone(code, name, color, tilt = false) {
  const p = await page(PHONE);
  await p.goto(`${BASE}/play.html?room=${code}&relay=${RELAY}`);
  await p.locator("#name").fill(name);
  await p.locator("#go").tap();
  if (tilt) {
    await p.evaluate(() => setInterval(() => window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: 18, gamma: -60 })), 33));
  }
  await p.locator(`.swatch[data-color="${color}"]`).tap();
  await p.waitForTimeout(300);
  return p;
}

const ONLY = process.env.ONLY;
try {
  if (!ONLY || ONLY === "racing") await homeAndRacing();
  if (!ONLY || ONLY === "bowling") await bowlingShots();
  if (!ONLY || ONLY === "sumo") await sumoShots();
  if (!ONLY || ONLY === "golf") await golfShots();
  if (!ONLY || ONLY === "draw") await drawShots();
  console.log(`Saved ${OUT}/*.jpg and the GIFs in docs/`);
} finally {
  await browser.close();
}

// ---- Home page, then Tilt Racers: lobby with phones, then a race with bots ----
async function homeAndRacing() {
  const home = await page({ viewport: { width: 1280, height: 800 } });
  await home.goto(`${BASE}/`);
  await home.waitForTimeout(2500);
  await shot(home, "home");

  const [racer, code] = await host("");
  const ada = await phone(code, "Ada", 0, true);
  await phone(code, "Bo", 1, true);
  await phone(code, "Cy", 3, true);
  await racer.locator('select[data-setting="grid"]').selectOption("8");
  await racer.waitForTimeout(1500);
  await shot(racer, "lobby");
  await racer.locator("#start").click();
  // The pretend phones can't steer, so the computer drives their cars for this picture.
  await racer.evaluate(() => {
    for (const car of window.__couch.race.cars.values()) {
      if (car.kind !== "bot") Object.assign(car, { kind: "bot", bot: { skill: "hard", wander: 0, itemTimer: 0 } });
    }
  });
  await racer.waitForTimeout(11000);
  await shot(racer, "racing");
  await shot(ada, "phone-wheel");
}

// ---- Strike Night: two bowlers; the first ball is a strike ----
async function bowlingShots() {
  const [bowling, code2] = await host("&game=strike-night");
  const mia = await phone(code2, "Mia", 4);
  const leo = await phone(code2, "Leo", 6);
  for (const p of [mia, leo]) await p.locator(".ready-btn").tap();
  await bowling.waitForFunction(() => window.__couch.race.phase === "aim", null, { timeout: 30000 });
  await bowling.waitForTimeout(1500);
  await shot(bowling, "bowling-aim");
  await strike(bowling);
  // The moment the pins fly: just after the ball meets them (in slow motion then).
  await bowling.waitForFunction(() => window.__couch.race.ball?.hit, null, { timeout: 15000, polling: 20 });
  await bowling.waitForTimeout(450);
  await shot(bowling, "bowling-strike");
  await bowling.waitForFunction(() => window.__couch.race.phase === "intro", null, { timeout: 15000 });
  await leo.waitForTimeout(1200);
  await shot(leo, "phone-bowl");

  // ---- The GIF: one throw, from the foul line to STRIKE! ----
  const FPS = 15, SECONDS = 6.4;
  const { context, clip, frames } = await clipPage();
  await clip.goto(`${BASE}/host.html?relay=${RELAY}&debug&game=strike-night`);
  await clip.addStyleTag({ content: ".fps { display: none !important; }" });
  await clip.waitForTimeout(1500);
  await clip.locator("#add-keyboard").click();
  await clip.locator("#start").click();
  await clip.waitForFunction(() => window.__couch.race.phase === "aim", null, { timeout: 30000 });
  await clip.waitForTimeout(1500); // the camera settles behind the bowler
  await clip.evaluate(() => window.__clock.start());
  for (let i = 0; i < 6; i++) await clip.evaluate((dt) => window.__clock.step(dt), 1 / FPS);
  await strike(clip);
  await film(clip, frames, FPS, SECONDS);
  await context.close();
  makeGif(frames, FPS, "docs/strike-night.gif");
}

// ---- Saucer Sumo: a phone and five computer players; then a GIF of the arena crumbling ----
async function sumoShots() {
  const [arena, code] = await host("&game=saucer-sumo");
  await arena.locator('select[data-setting="bots"]').selectOption("5");
  const zoe = await phone(code, "Zoe", 2);
  await zoe.locator(".ready-btn").tap();
  await arena.waitForFunction(() => window.__couch.race.phase === "fight", null, { timeout: 40000 });
  await zoe.waitForTimeout(1200);
  await shot(zoe, "phone-arena");
  // The pretend phone can't drive, so a computer player's brain drives its saucer from here on.
  await arena.evaluate(botsDriveEveryone);
  await arena.waitForTimeout(5000);
  await shot(arena, "sumo-fight");

  // The GIF: from just before the outer ring goes, as it crumbles round the fight.
  const FPS = 15, SECONDS = 7;
  const { context, clip, frames } = await clipPage();
  await clip.goto(`${BASE}/host.html?relay=${RELAY}&debug&game=saucer-sumo`);
  await clip.addStyleTag({ content: ".fps { display: none !important; }" });
  await clip.waitForTimeout(1500);
  await clip.locator('select[data-setting="bots"]').selectOption("5");
  await clip.locator("#add-keyboard").click();
  await clip.locator("#start").click();
  await clip.waitForFunction(() => window.__couch.race.phase === "fight", null, { timeout: 40000 });
  await clip.evaluate(botsDriveEveryone);
  await clip.evaluate(() => { window.__couch.race.roundTime = 20; });
  await clip.evaluate(() => window.__clock.start());
  for (let i = 0; i < FPS * 2; i++) await clip.evaluate((dt) => window.__clock.step(dt), 1 / FPS); // the camera settles
  await film(clip, frames, FPS, SECONDS);
  await context.close();
  makeGif(frames, FPS, "docs/saucer-sumo.gif");
}

// ---- Lagoon Links: a phone and five computer golfers; then a GIF of the fly-over and the first putts ----
async function golfShots() {
  const [course, code] = await host("&game=lagoon-links");
  await course.locator('select[data-setting="bots"]').selectOption("5");
  const zoe = await phone(code, "Zoe", 2);
  await zoe.locator(".ready-btn").tap();
  await course.waitForFunction(() => window.__couch.race.phase === "play", null, { timeout: 40000 });
  await zoe.waitForTimeout(1200);
  // Aim at the cup on the map (hole 1's cup is up in its top right corner), then hold the pad
  // pulled back about half way.
  await zoe.evaluate(() => {
    const map = document.querySelector("#hole-map").getBoundingClientRect();
    const tap = (type, x, y) => document.querySelector("#hole-map").dispatchEvent(new PointerEvent(type, { pointerId: 2, clientX: x, clientY: y, bubbles: true }));
    tap("pointerdown", map.left + map.width * 0.77, map.top + map.height * 0.3);
    tap("pointerup", map.left + map.width * 0.77, map.top + map.height * 0.3);
    const pad = document.querySelector("#putt-pad");
    const r = pad.getBoundingClientRect();
    const ev = (type, dy) => pad.dispatchEvent(new PointerEvent(type, { pointerId: 3, clientX: r.left + r.width / 2, clientY: r.top + r.height * 0.2 + dy, bubbles: true }));
    ev("pointerdown", 0);
    for (let i = 1; i <= 6; i++) ev("pointermove", r.height * 0.06 * i);
  });
  await zoe.waitForTimeout(400);
  await shot(zoe, "phone-putt");
  await zoe.evaluate(() => document.querySelector("#putt-pad").dispatchEvent(new PointerEvent("pointerup", { pointerId: 3, bubbles: true })));
  // Once most of the computer golfers have putted too, with balls rolling all over the hole.
  await course.waitForFunction(() => [...window.__couch.race.players.values()].filter((p) => p.strokes > 0).length >= 4, null, { timeout: 60000 });
  await course.waitForTimeout(700);
  await shot(course, "golf-play");

  // The GIF: the camera's fly-over of the tiki spinner hole, then everyone's first putts.
  const FPS = 15;
  const { context, clip, frames } = await clipPage();
  await clip.goto(`${BASE}/host.html?relay=${RELAY}&debug&game=lagoon-links`);
  await clip.addStyleTag({ content: ".fps { display: none !important; }" });
  await clip.waitForTimeout(1500);
  await clip.locator('select[data-setting="bots"]').selectOption("5");
  await clip.locator('select[data-setting="holes"]').selectOption("3");
  await clip.locator("#add-keyboard").click();
  await clip.locator("#start").click();
  await clip.waitForFunction(() => window.__couch.race.phase === "intro", null, { timeout: 40000 });
  // Play the spinner hole first instead: start the game's hole list again from it.
  await clip.evaluate(() => { const g = window.__couch.race; g.holes = [2, 3, 8]; g.index = -1; g.phase = "scorecard"; g.timer = 99; });
  await clip.waitForFunction(() => window.__couch.race.index === 0 && window.__couch.race.phase === "intro", null, { timeout: 20000 });
  await clip.evaluate(() => window.__clock.start());
  await film(clip, frames, FPS, 5);
  // Keys 1 putts too (a pretend player can't press keys in time with the stepped clock).
  await clip.evaluate(() => {
    const { race: game, session } = window.__couch;
    session.message("kb1", { t: "putt", p: 520, a: Math.round(game.players.get("kb1").aim * 1000) });
  });
  await film(clip, frames, FPS, 4, FPS * 5);
  await context.close();
  makeGif(frames, FPS, "docs/lagoon-links.gif");
}

// ---- Scribble Rush: four phones; one draws a lighthouse with its finger, the others guess; then
// a GIF of the drawing appearing on the big screen as the guesses come in ----
async function drawShots() {
  const [desk, code] = await host("&game=scribble-rush");
  const names = ["Maya", "Kasun", "Theo", "Nethmi"];
  const phones = {};
  for (const [i, name] of names.entries()) phones[name] = await phone(code, name, [0, 1, 3, 5][i]);
  for (const p of Object.values(phones)) await p.locator(".ready-btn").tap();
  await desk.waitForFunction(() => window.__couch.race.phase === "pick", null, { timeout: 20000 });
  // Whoever draws first gets "lighthouse" as the medium word.
  const drawer = await desk.evaluate(() => {
    const g = window.__couch.race;
    g.choices[1] = { level: "medium", word: "lighthouse" };
    return g.players.get(g.drawer).name;
  });
  const artist = phones[drawer];
  const [a, b, c] = names.filter((n) => n !== drawer).map((n) => phones[n]);
  await artist.waitForTimeout(600);
  await shot(artist, "phone-pick");
  await artist.locator('[data-choice="1"]').tap();
  await desk.waitForFunction(() => window.__couch.race.phase === "draw");
  await artist.waitForTimeout(500);
  // Draw it with the phone's own tools, stroke by stroke.
  const actions = lighthouse();
  for (const act of actions) {
    await artist.locator(`[data-ink="${act.ink}"]`).tap();
    if (act.fill) await artist.locator("#tool-fill").tap();
    else {
      await artist.locator("#tool-pen").tap();
      await artist.locator(`[data-size="${act.size}"]`).tap();
    }
    await artist.evaluate((act) => {
      const el = document.querySelector("#draw-paper");
      const r = el.getBoundingClientRect();
      const ev = (type, [x, y]) => el.dispatchEvent(new PointerEvent(type, { pointerId: 9, isPrimary: true, bubbles: true, clientX: r.left + (x / 1000) * r.width, clientY: r.top + (y / 625) * r.height }));
      if (act.fill) return ev("pointerdown", act.fill);
      ev("pointerdown", act.pts[0]);
      for (const p of act.pts.slice(1)) ev("pointermove", p);
      ev("pointerup", act.pts[act.pts.length - 1]);
    }, act);
  }
  await artist.locator('[data-ink="0"]').tap();
  await artist.locator("#tool-pen").tap();
  // The phone sends ten messages a second: wait until the big screen has every line.
  await desk.waitForFunction((n) => window.__couch.race.drawing.ops.length >= n, actions.length, { timeout: 60000 });
  await desk.evaluate(() => { window.__couch.race.timer = 41; }); // past half time: a letter shows
  await shot(artist, "phone-draw");
  const guess = async (p, w) => { await p.locator("#guess-input").fill(w); await p.locator("#guess-send").tap(); await p.waitForTimeout(800); };
  await guess(a, "tower");
  await guess(b, "candle");
  await guess(c, "light");
  await guess(c, "lighthous");
  await shot(c, "phone-guess");
  await guess(a, "lamp post");
  await guess(b, "lighthouse");
  await desk.waitForTimeout(300);
  await shot(desk, "draw-play");

  // The GIF: the same drawing arriving at twice a phone's pace, with guesses as it takes shape.
  const FPS = 12; // (the frame loop below steps the clock by 1/12 s)
  const { context, clip, frames } = await clipPage();
  await clip.goto(`${BASE}/host.html?relay=${RELAY}&debug&game=scribble-rush`);
  await clip.addStyleTag({ content: ".fps, .tools { display: none !important; }" });
  await clip.waitForTimeout(1500);
  await clip.evaluate(() => {
    const { session } = window.__couch;
    const game = session.state;
    [["p1", "Maya"], ["p2", "Kasun"], ["p3", "Theo"], ["p4", "Nethmi"]].forEach(([pid, name]) => session.join(pid, name, "phone"));
    session.start();
    game.choices[1] = { level: "medium", word: "lighthouse" };
    session.message(game.drawer, { t: "word", i: 1 });
  });
  await clip.evaluate(() => window.__clock.start());
  const msgs = inkMessages(actions);
  // Frame → who guesses what (guessers in turn); at frame 60 the clock passes half time and a
  // letter of the word shows.
  const guesses = { 30: "tower", 50: "candle", 66: "lighthous", 78: "rocket", 92: "lighthouse" };
  const order = await clip.evaluate(() => { const g = window.__couch.race; return g.order.filter((p) => p !== g.drawer); });
  for (let frame = 0, sent = 0, said = 0; frame < 118; frame++) {
    const batch = msgs.slice(sent, sent + 2);
    sent += batch.length;
    const guess = guesses[frame] ? [order[said++ % order.length], guesses[frame]] : null;
    await clip.evaluate(({ batch, guess, half }) => {
      const { race: game, session } = window.__couch;
      for (const m of batch) session.message(game.drawer, m);
      if (guess) session.message(guess[0], { t: "guess", w: guess[1] });
      if (half) game.timer = game.settings.time / 2 + 0.05;
      window.__clock.step(1 / 12);
    }, { batch, guess, half: frame === 60 });
    await clip.screenshot({ path: join(frames, `f${String(frame).padStart(3, "0")}.png`) });
  }
  await context.close();
  makeGif(frames, FPS, "docs/scribble-rush.gif");
}

// Hands every player's saucer to a copy of a computer player's brain (pretend phones can't drive).
function botsDriveEveryone() {
  const game = window.__couch.race;
  const brain = [...game.players.values()].find((p) => p.brain)?.brain;
  for (const p of game.players.values()) {
    if (p.kind !== "bot" && brain) Object.assign(p, { kind: "bot", brain: structuredClone(brain) });
  }
}

// A page on the stepped clock (below), for filming a GIF frame by frame.
async function clipPage() {
  const frames = mkdtempSync(join(tmpdir(), "couch-frames-"));
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await context.addInitScript(steppedClock);
  await context.addInitScript(highGraphics); // the stepped frames would look slow and switch it off
  return { context, clip: await context.newPage(), frames };
}

// Films `seconds` of the stepped clock; `first` numbers the frames on from an earlier film().
async function film(clip, frames, fps, seconds, first = 0) {
  for (let i = first; i < first + fps * seconds; i++) {
    await clip.evaluate((dt) => window.__clock.step(dt), 1 / fps);
    await clip.screenshot({ path: join(frames, `f${String(i).padStart(3, "0")}.png`) });
  }
}

function makeGif(frames, fps, out) {
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(fps), "-i", join(frames, "f%03d.png"), "-vf",
    "scale=560:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=80:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
    out]);
  rmSync(frames, { recursive: true, force: true });
}

// Runs the page on a clock this tool moves (window.__clock.step(seconds)) once __clock.start() is
// called: performance.now() and requestAnimationFrame both follow it, so every frame of the GIF is
// exactly 1/FPS later than the last however long the browser takes to draw it.
function steppedClock() {
  const realNow = performance.now.bind(performance);
  const realRaf = window.requestAnimationFrame.bind(window);
  const clock = { manual: false, t: 0, queue: [] };
  window.__clock = clock;
  performance.now = () => (clock.manual ? clock.t : realNow());
  window.requestAnimationFrame = (cb) => {
    if (clock.manual) { clock.queue.push(cb); return clock.queue.length; }
    return realRaf((ts) => cb(clock.manual ? clock.t : ts));
  };
  clock.start = () => { clock.t = realNow(); clock.manual = true; };
  clock.step = (dt) => {
    clock.t += dt * 1000;
    for (const cb of clock.queue.splice(0)) cb(clock.t);
  };
}

// Bowls the current bowler's ball with a seed and throw that end in a strike.
async function strike(p) {
  await p.evaluate(({ seed, aim, speed, curve }) => {
    const { race: game, session } = window.__couch;
    const pid = game.order[game.turn];
    game.seed = seed - game.throws * 7919; // this throw's random wobble comes from the seed we want
    session.message(pid, { t: "aim", x: aim });
    session.message(pid, { t: "bowl", s: speed, c: curve });
  }, STRIKE);
}
