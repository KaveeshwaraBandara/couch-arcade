// Performance check of the built site: how much each page downloads on a first visit, and how
// smoothly the host runs on a slow computer (the CPU slowed down 4x) with 8 cars racing, a game of
// bowling, 8 saucers fighting, 8 golfers putting and a Scribble Rush drawing coming in.
//
//   npm run perf
//
// Serves dist/ with `vite preview` and drives Playwright's Chromium. It asks for the computer's
// real graphics chip (Vulkan); if that isn't available, the numbers come from software
// rendering and are only a rough guide. The host runs without a relay here (keyboard player and
// bots only), so nothing is sent anywhere.
import { preview } from "vite";
import { chromium } from "@playwright/test";
import { lighthouse, inkMessages } from "./sketch.mjs";

const MAX_PAGE_KB = 1500; // first load of any page, everything included…
// …except the big screens, which also fetch the 3D car model and two sky photos (about 6.5 MB)
// once the page is running. They load in the background (the race never waits for them) and the
// browser caches them after the first visit.
const MAX_KB = { "host.html": 8000, "screen.html?room=ABCD": 8000 };
const MIN_FPS = 55; // average frames per second on the host, CPU slowed down 4x
const CPU_SLOWDOWN = 4;
const PORT = 4175;
const base = `http://localhost:${PORT}/`;
const NO_RELAY = "relay=ws://127.0.0.1:9"; // nothing listens there: the host plays offline

const server = await preview({ preview: { port: PORT, strictPort: true } });
const browser = await chromium.launch({ args: ["--enable-gpu", "--use-angle=vulkan", "--enable-features=Vulkan"] });
let failed = false;
const verdict = (ok) => { if (!ok) failed = true; return ok ? "ok" : "TOO SLOW / TOO BIG"; };

try {
  console.log("First visit (cold cache), everything the page downloads:");
  for (const [page, settle] of [["", 6000], ["host.html", 4000], ["play.html?room=ABCD", 2500], ["screen.html?room=ABCD", 3000]]) {
    const kb = await pageWeight(base + page, settle);
    console.log(`  ${(page || "index.html").padEnd(24)} ${String(Math.round(kb)).padStart(5)} KB   ${verdict(kb <= (MAX_KB[page] ?? MAX_PAGE_KB))}`);
  }

  console.log(`\nHost at ${CPU_SLOWDOWN}x slower CPU, 1920x1080:`);
  const race = await hostRun("", async (page) => {
    await page.locator('select[data-setting="grid"]').selectOption("8");
    await page.locator("#add-keyboard").click(); // 1 keyboard car + 7 bots
    await page.locator("#start").click();
    await page.waitForFunction(() => window.__couch.race.phase === "racing", null, { timeout: 15000 });
    return 12000;
  });
  report("Tilt Racers, 8 cars", race);
  const bowl = await hostRun("&game=strike-night", async (page) => {
    await page.locator("#add-keyboard").click();
    await page.locator("#start").click();
    // Bowl a few balls while measuring: hold ↑ for a moment, let go, wait for the next turn.
    (async () => {
      for (let i = 0; i < 3; i++) {
        await page.waitForFunction(() => ["intro", "aim"].includes(window.__couch.race.phase), null, { timeout: 20000 }).catch(() => {});
        await page.keyboard.down("ArrowUp");
        await page.waitForTimeout(500);
        await page.keyboard.up("ArrowUp");
        await page.waitForTimeout(1000);
      }
    })();
    return 14000;
  });
  report("Strike Night, bowling", bowl);
  const sumo = await hostRun("&game=saucer-sumo", async (page) => {
    await page.locator('select[data-setting="bots"]').selectOption("7");
    await page.locator("#add-keyboard").click(); // 1 keyboard saucer + 7 bots
    await page.locator("#start").click();
    await page.waitForFunction(() => window.__couch.race.phase === "fight", null, { timeout: 30000 });
    // From just before the arena starts crumbling, so the falling tiles are measured too.
    await page.evaluate(() => { window.__couch.race.roundTime = 22; });
    return 12000;
  });
  report("Saucer Sumo, 8 saucers", sumo);
  const golf = await hostRun("&game=lagoon-links", async (page) => {
    await page.locator('select[data-setting="bots"]').selectOption("7");
    await page.locator("#add-keyboard").click(); // 1 keyboard golfer + 7 bots
    await page.locator("#start").click();
    // From the fly-over's end, so the whole island and then eight balls rolling are measured.
    await page.waitForFunction(() => window.__couch.race.phase === "intro", null, { timeout: 30000 });
    await page.evaluate(() => { window.__couch.race.timer = 3; });
    return 12000;
  });
  report("Lagoon Links, 8 golfers", golf);
  const draw = await hostRun("&game=scribble-rush", async (page) => {
    // Keyboard players can't draw, so four pretend phones join through the game itself (they
    // have no phone, so nothing is sent), and the README's lighthouse arrives at a phone's pace
    // (one ink message every 100 ms) while measuring, with a guess now and then.
    await page.evaluate(() => {
      const { session } = window.__couch;
      ["Maya", "Kasun", "Theo", "Nethmi"].forEach((name, i) => session.join(`p${i}`, name, "phone"));
      session.start();
      session.message(session.state.drawer, { t: "word", i: 1 });
    });
    const msgs = inkMessages(lighthouse());
    (async () => {
      for (let i = 0; i < msgs.length; i++) {
        const ok = await page.evaluate(({ m, i }) => {
          const { session } = window.__couch;
          const game = session.state;
          if (!game) return false;
          session.message(game.drawer, m);
          if (i % 25 === 12) session.message(game.order.find((p) => p !== game.drawer), { t: "guess", w: `guess ${i}` });
          return true;
        }, { m: msgs[i], i }).catch(() => false);
        if (!ok) return; // the page has closed: measuring is over
        await new Promise((done) => setTimeout(done, 100));
      }
    })();
    return 12000;
  });
  report("Scribble Rush, drawing", draw);
} finally {
  await browser.close();
  server.httpServer.close();
}
process.exit(failed ? 1 : 0);

// Bytes transferred (compressed) for one page in a fresh browser, including service workers,
// web fonts and anything it loads a moment later (like the home page's live preview).
async function pageWeight(url, settle) {
  const context = await browser.newContext({ viewport: { width: 1280, height: 800 } });
  let bytes = 0;
  context.on("requestfinished", async (req) => {
    const s = await req.sizes().catch(() => null);
    if (s) bytes += s.responseBodySize + s.responseHeadersSize;
  });
  const page = await context.newPage();
  await page.goto(url, { waitUntil: "load" });
  await page.waitForTimeout(settle);
  await context.close();
  return bytes / 1024;
}

// Opens the host with ?debug, sets up a game with `setup` (which returns how long to measure, in
// ms), and records the time between frames while it runs.
async function hostRun(query, setup) {
  const context = await browser.newContext({ viewport: { width: 1920, height: 1080 } });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await page.goto(`${base}host.html?${NO_RELAY}&debug${query}`);
  const gpu = await page.evaluate(() => {
    const gl = document.createElement("canvas").getContext("webgl2");
    const info = gl?.getExtension("WEBGL_debug_renderer_info");
    return info ? gl.getParameter(info.UNMASKED_RENDERER_WEBGL) : "unknown";
  });
  await page.waitForTimeout(1500); // graphics loaded
  const ms = await setup(page);
  await cdp.send("Emulation.setCPUThrottlingRate", { rate: CPU_SLOWDOWN });
  await page.evaluate(() => {
    window.__gaps = [];
    let last = performance.now();
    const tick = (t) => { window.__gaps.push(t - last); last = t; requestAnimationFrame(tick); };
    requestAnimationFrame(tick);
  });
  await page.waitForTimeout(ms);
  const gaps = await page.evaluate(() => window.__gaps.slice(5)); // skip the first frames
  const quality = await page.evaluate(() => window.__couch.quality ?? "n/a");
  await context.close();
  gaps.sort((a, b) => a - b);
  const total = gaps.reduce((s, g) => s + g, 0);
  return {
    gpu, quality,
    fps: (gaps.length / total) * 1000,
    p95: gaps[Math.floor(gaps.length * 0.95)],
    slow: gaps.filter((g) => g > 20).length / gaps.length,
  };
}

function report(label, r) {
  console.log(`  ${label.padEnd(24)} ${r.fps.toFixed(1).padStart(5)} fps avg, 95% of frames within ${r.p95.toFixed(1)} ms, ` +
    `${Math.round(r.slow * 100)}% over 20 ms, graphics: ${r.quality}   ${verdict(r.fps >= MIN_FPS)}`);
  console.log(`  ${"".padEnd(24)} (graphics chip: ${r.gpu})`);
}
