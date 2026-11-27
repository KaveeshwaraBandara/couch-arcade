// Smoke test: a host and two phones play the start of a race through the local relay.
import { test, expect } from "@playwright/test";
import { openHost, joinPhone, tilt } from "./helpers.js";

test("two phones join, start a race from a phone, and steer by tilting", async ({ browser }) => {
  const errors = [];
  const { page: host, code } = await openHost(browser, errors);

  const ada = await joinPhone(browser, code, "Ada", errors);
  const bo = await joinPhone(browser, code, "Bo", errors);

  // Both racers show up in the host's lobby.
  await expect(host.locator("#players li:not(.empty)")).toHaveCount(2);
  await expect(host.locator("#players")).toContainText("Ada");
  await expect(host.locator("#players")).toContainText("Bo");

  // Any phone can start the race.
  await expect(ada.locator("#start-race")).toBeVisible();
  await ada.locator("#start-race").tap();

  // The host leaves the lobby and its HUD lists both racers.
  await expect(host.locator("#lobby")).toBeHidden();
  await expect(host.locator("#hud .line")).toHaveCount(2);

  // Tilting the phone turns its on-screen wheel (the steering value is what gets sent).
  await tilt(ada, 0, 25);
  await expect(ada.locator("#wheel")).not.toHaveAttribute("style", /rotate\(0deg\)/);
  await expect(ada.locator("#wheel")).toHaveAttribute("style", /rotate\(-?\d+(\.\d+)?deg\)/);

  // The other phone hears about the race too.
  await expect(bo.locator("#big")).not.toHaveText("");

  expect(errors).toEqual([]);
});
