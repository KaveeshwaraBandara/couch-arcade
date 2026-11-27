// Draws the link-preview picture (web/public/og-image.png, 1200×630) that WhatsApp, Discord and
// others show when someone shares a Couch Arcade link.
//
//   node tools/make-share-image.mjs
//
// Uses Playwright's Chromium (installed by `npm run setup`) and Google Fonts, so it needs the
// internet. The output is committed; run this again only to change the picture.
import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { TRACKS } from "../web/js/sim/tracks/index.js";
import { trackPreviewSvg } from "../web/js/render/track-preview.js";

const root = resolve(dirname(fileURLToPath(import.meta.url)), "..");
const car = (n) => `data:image/png;base64,${readFileSync(resolve(root, `web/public/assets/cars/car_${n}.png`)).toString("base64")}`;

// A few cars dotted around the figure-eight, in different colours (hue-rotated from orange).
const track = TRACKS.figure8;
const cars = [[40, 0, 1], [70, 150, 2], [175, 200, 3], [300, 280, 4], [400, 100, 5]].map(([i, hue, model]) => {
  const p = track.points[(i * 1) % track.n];
  const [dx, dy] = track.dirAt(i);
  const left = (p[0] / 1600) * 100, top = (p[1] / 900) * 100;
  const deg = (Math.atan2(dy, dx) * 180) / Math.PI + 90;
  return `<img src="${car(model)}" style="left:${left}%;top:${top}%;transform:translate(-50%,-50%) rotate(${deg}deg);filter:hue-rotate(${hue}deg) saturate(1.3)">`;
}).join("");

const html = `<!doctype html><html><head>
<link rel="stylesheet" href="https://fonts.googleapis.com/css2?family=Bricolage+Grotesque:opsz,wght@12..96,800&family=Atkinson+Hyperlegible:wght@700&display=block">
<style>
  body { margin: 0; width: 1200px; height: 630px; overflow: hidden; color: #f2f4ff; font-family: "Atkinson Hyperlegible", sans-serif;
    background: radial-gradient(700px 420px at 90% 0%, rgba(62,224,197,.25), transparent 70%),
                radial-gradient(600px 420px at 0% 100%, rgba(255,93,240,.18), transparent 70%), #0b0e1a; }
  .wrap { display: grid; grid-template-columns: 520px 1fr; gap: 40px; align-items: center; height: 100%; padding: 0 56px; box-sizing: border-box; }
  .eyebrow { color: #3ee0c5; letter-spacing: .14em; text-transform: uppercase; font-size: 22px; }
  h1 { font-family: "Bricolage Grotesque", sans-serif; font-weight: 800; font-size: 76px; line-height: .98; margin: 14px 0 22px; letter-spacing: -.02em; }
  p { font-size: 28px; color: #b1badf; margin: 0; line-height: 1.3; }
  .pill { display: inline-block; margin-top: 30px; background: #ffb23e; color: #2a1700; font-size: 26px; padding: 12px 26px; border-radius: 18px; box-shadow: 0 7px 0 #b36d1a; }
  .screen { position: relative; border-radius: 26px; overflow: hidden; box-shadow: 0 0 0 10px #141a2e, 0 0 0 12px #333e70, 0 30px 60px rgba(0,0,0,.5); transform: rotate(2deg); }
  .screen svg { display: block; width: 100%; height: auto; }
  .screen img { position: absolute; width: 26px; }
</style></head><body><div class="wrap">
  <div><div class="eyebrow">Couch Arcade</div><h1>Your phone is the controller</h1>
  <p>Free party racing on any screen. Scan the code, tilt to steer.</p><div class="pill">Up to 8 players</div></div>
  <div class="screen">${trackPreviewSvg(track, 580)}${cars}</div>
</div></body></html>`;

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await page.setContent(html, { waitUntil: "networkidle" });
await page.evaluate(() => document.fonts.ready);
const out = resolve(root, "web/public/og-image.png");
await page.screenshot({ path: out });
await browser.close();
console.log("wrote", out);
