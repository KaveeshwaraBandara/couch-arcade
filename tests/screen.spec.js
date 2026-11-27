// A far-away friend's remote screen follows the host's race through snapshots.
import { test, expect } from "./helpers.js";

test("a remote screen mirrors the host's race", async ({ app }) => {
  const { page: host, code } = await app.host();
  await host.locator('select[data-setting="grid"]').selectOption("0"); // no bots: one racer
  const screen = await app.screen(code);
  await expect(screen.locator("#room-code")).toHaveText(code);

  const ada = await app.join(code, "Ada");
  // The screen's lobby lists the player from the host's snapshots.
  await expect(screen.locator("#players")).toContainText("Ada");

  await ada.locator(".ready-btn").tap();
  await expect(screen.locator("#players")).toContainText("Ready");
  await expect(screen.locator("#lobby")).toBeHidden({ timeout: 8000 });
  await expect(screen.locator("#hud .line")).toHaveCount(1);
  await expect(screen.locator("#hud")).toContainText("Ada");
  await expect(host.locator("#hud")).toContainText("Ada");
  // It plays a little behind the host, smoothly, and says so.
  await expect(screen.locator("#link")).toContainText(/Live · \d+ ms behind/);
  // Everyone's ping: the screen's and the host's own (to the relay), and each phone's on the host.
  await expect(screen.locator("#link")).toContainText(/ping \d+ ms/);
  await expect(host.locator("#status")).toHaveText(/online · \d+ ms/);

  expect(app.errors).toEqual([]);
});
