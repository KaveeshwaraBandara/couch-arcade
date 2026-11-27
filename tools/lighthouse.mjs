// Checks every page of the built site with Lighthouse (accessibility and best practices) and
// fails if any score is below 90.
//
//   npm run lighthouse
//
// Serves dist/ with `vite preview`, then runs a pinned Lighthouse with Playwright's Chromium.
import { preview } from "vite";
import { chromium } from "@playwright/test";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const LIGHTHOUSE = "lighthouse@13.6.0";
const run = promisify(execFile);
const MIN = 90;
const PAGES = ["", "host.html?room=ABCD", "play.html?room=ABCD", "screen.html?room=ABCD"];

const server = await preview({ preview: { port: 4174, strictPort: true } });
const base = "http://localhost:4174/";
const out = mkdtempSync(join(tmpdir(), "couch-lighthouse-"));
let failed = false;
try {
  for (const page of PAGES) {
    const file = join(out, `${page.split(".")[0] || "index"}.json`);
    // Async on purpose: the preview server runs in this same process and must keep answering.
    await run("npx", ["-y", LIGHTHOUSE, base + page, "--only-categories=accessibility,best-practices",
      "--output=json", `--output-path=${file}`, "--quiet", "--chrome-flags=--headless=new --no-sandbox"],
    { env: { ...process.env, CHROME_PATH: chromium.executablePath() } });
    const { categories } = JSON.parse(readFileSync(file, "utf8"));
    const scores = Object.values(categories).map((c) => [c.title, Math.round(c.score * 100)]);
    console.log(`${(page || "index.html").padEnd(24)} ${scores.map(([t, s]) => `${t} ${s}`).join("  ")}`);
    if (scores.some(([, s]) => s < MIN)) failed = true;
  }
} finally {
  server.httpServer.close();
}
if (failed) {
  console.error(`Some scores are below ${MIN}. Reports: ${out}`);
  process.exit(1);
}
