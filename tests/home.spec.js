// The home page: pitch, live preview, and getting into a room.
import { test, expect } from "./helpers.js";

test("the home page shows the games, a live race, and takes you into a room", async ({ app }) => {
  const page = await app.newPage("home", { viewport: { width: 1280, height: 800 } });
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("Every phone is a controller");
  await expect(page.locator(".game-card.playable h3")).toHaveText("Tilt Racers");
  await expect(page.locator(".steps li")).toHaveCount(3);
  // The live preview replaces the still picture once it's running.
  await expect(page.locator("#attract-still")).toBeHidden({ timeout: 15_000 });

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
