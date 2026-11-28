// The home page: the game-style main menu, the games, and getting into a room.
import { test, expect } from "./helpers.js";

test("the home page menu shows the games and takes you into a room", async ({ app }) => {
  const page = await app.newPage("home", { viewport: { width: 1280, height: 800 } });
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("Every phone is a controller");
  await expect(page.locator(".game-card.playable h3")).toHaveText(["Tilt Racers", "Strike Night", "Saucer Sumo", "Lagoon Links", "Scribble Rush"]);
  // Each card's button opens a room with that game.
  await expect(page.locator(".game-card a", { hasText: "Play Strike Night" })).toHaveAttribute("href", /host\.html\?game=strike-night/);
  await expect(page.locator(".game-card a", { hasText: "Play Saucer Sumo" })).toHaveAttribute("href", /host\.html\?game=saucer-sumo/);
  await expect(page.locator(".game-card a", { hasText: "Play Lagoon Links" })).toHaveAttribute("href", /host\.html\?game=lagoon-links/);
  await expect(page.locator(".game-card a", { hasText: "Play Scribble Rush" })).toHaveAttribute("href", /host\.html\?game=scribble-rush/);
  await expect(page.locator(".steps li")).toHaveCount(3);
  // The menu works with arrow keys, like a console: down opens "Join with a phone"
  await page.locator("#tab-play").focus();
  await page.keyboard.press("ArrowDown");
  await expect(page.locator("#panel-join")).toBeVisible();
  await expect(page.locator("#panel-play")).toBeHidden();
  await page.keyboard.press("End");
  await expect(page.locator("#tab-how")).toHaveAttribute("aria-selected", "true");
  await expect(page.locator(".steps li").first()).toBeVisible();
  // …and a click opens a panel too.
  await page.locator("#tab-join").click();

  // A code that can't exist is refused on the spot…
  await page.locator("#join-code").fill("XX");
  await page.locator("#join-form button").click();
  await expect(page).toHaveURL(/\/$/);
  // …a real-looking one goes to the controller.
  await page.locator("#join-code").fill("abcd");
  await expect(page.locator("#join-code")).toHaveValue("ABCD");
  await page.locator("#join-form button").click();
  await expect(page).toHaveURL(/play\.html\?room=ABCD/);
  expect(app.errors).toEqual([]);
});

test("Start a room opens the host screen", async ({ app }) => {
  const page = await app.newPage("home", { viewport: { width: 390, height: 844 } });
  await page.goto("/");
  await page.locator("#host-link").click();
  await expect(page).toHaveURL(/host\.html/);
  await expect(page.locator("#room-code")).toHaveText(/^[A-Z0-9]{4}$/);
});

test("pages have link-preview tags, icons and a manifest", async ({ app }) => {
  const page = await app.newPage("meta", { viewport: { width: 800, height: 600 } });
  for (const path of ["/", "/screen.html?room=ABCD", "/play.html?room=ABCD"]) {
    await page.goto(path);
    const og = await page.locator('meta[property="og:image"]').getAttribute("content");
    expect(og, path).toMatch(/^https:\/\/.+\/og-image\.png$/);
    await expect(page.locator('meta[name="twitter:card"]')).toHaveAttribute("content", "summary_large_image");
    await expect(page.locator('link[rel="icon"][type="image/svg+xml"]')).toHaveCount(1);
    expect(await page.locator('link[rel="manifest"]').count(), path).toBe(1);
  }
  const shared = await (await page.request.get("/og-image.png")).body();
  expect(shared.length).toBeGreaterThan(10_000);
});

test("no analytics during development, and the privacy note doesn't claim any", async ({ app }) => {
  const page = await app.newPage("privacy", { viewport: { width: 800, height: 600 } });
  const beacons = [];
  page.on("request", (r) => { if (r.url().includes("cloudflareinsights")) beacons.push(r.url()); });
  await page.goto("/");
  await expect(page.locator(".site-footer")).toContainText("no cookies");
  await expect(page.locator("#analytics-note")).toBeHidden();
  await page.waitForTimeout(1000);
  expect(beacons).toEqual([]);
});
