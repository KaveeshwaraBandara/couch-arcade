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
// high graphics on, which a slow software chip would otherwise switch off); ONLY=bowling skips the
// home page and racing pictures.
import { chromium } from "@playwright/test";
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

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

try {
  if (process.env.ONLY !== "bowling") await homeAndRacing();

  // ---- Strike Night: two bowlers; the first ball is a strike ----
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
  const frames = mkdtempSync(join(tmpdir(), "couch-frames-"));
  const context = await browser.newContext({ viewport: { width: 960, height: 540 } });
  await context.addInitScript(steppedClock);
  await context.addInitScript(highGraphics); // the stepped frames would look slow and switch it off
  const clip = await context.newPage();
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
  for (let i = 0; i < FPS * SECONDS; i++) {
    await clip.evaluate((dt) => window.__clock.step(dt), 1 / FPS);
    await clip.screenshot({ path: join(frames, `f${String(i).padStart(3, "0")}.png`) });
  }
  await context.close();
  execFileSync("ffmpeg", ["-y", "-loglevel", "error", "-framerate", String(FPS), "-i", join(frames, "f%03d.png"), "-vf",
    "scale=560:-1:flags=lanczos,split[a][b];[a]palettegen=max_colors=80:stats_mode=diff[p];[b][p]paletteuse=dither=bayer:bayer_scale=4",
    "docs/strike-night.gif"]);
  rmSync(frames, { recursive: true, force: true });
  console.log(`Saved ${OUT}/*.jpg and docs/strike-night.gif`);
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
