// A far-away friend's remote screen follows the host's race through snapshots.
import { test, expect } from "@playwright/test";
import { openHost, joinPhone, RELAY, watchErrors } from "./helpers.js";

test("a remote screen mirrors the host's race", async ({ browser }) => {
  const errors = [];
  const { page: host, code } = await openHost(browser, errors);

  const context = await browser.newContext({ viewport: { width: 1024, height: 600 } });
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (r) => r.fulfill({ status: 200, contentType: "text/css", body: "" }));
  const screen = await context.newPage();
  watchErrors(screen, errors, "screen");
  await screen.goto(`/screen.html?room=${code}&relay=${RELAY}`);
  await expect(screen.locator("#room-code")).toHaveText(code);

  const ada = await joinPhone(browser, code, "Ada", errors);
  // The screen's lobby lists the player from the host's snapshots.
  await expect(screen.locator("#players")).toContainText("Ada");

  await ada.locator("#start-race").tap();
  await expect(screen.locator("#lobby")).toBeHidden();
  await expect(screen.locator("#hud .line")).toHaveCount(1);
  await expect(screen.locator("#hud")).toContainText("Ada");
  await expect(host.locator("#hud")).toContainText("Ada");

  expect(errors).toEqual([]);
});
