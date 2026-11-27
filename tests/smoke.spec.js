// Smoke test: a host and two phones play the start of a race through the local relay.
import { test, expect, startSensor, setPose } from "./helpers.js";

test("two phones join, get ready, race, and steer by tilting", async ({ app }) => {
  const { page: host, code } = await app.host();
  await host.locator('select[data-setting="grid"]').selectOption("0"); // just the two phones, no bots

  const ada = await app.join(code, "Ada");
  await startSensor(ada);
  const bo = await app.join(code, "Bo");
  await startSensor(bo);

  // Both racers show up in the host's lobby.
  await expect(host.locator("#players li:not(.empty)")).toHaveCount(2);
  await expect(host.locator("#players")).toContainText("Ada");
  await expect(host.locator("#players")).toContainText("Bo");

  // Both tap READY on their phones; the race starts by itself 3 seconds later.
  await ada.locator(".ready-btn").tap();
  await bo.locator(".ready-btn").tap();

  // The host leaves the lobby and its HUD lists both racers.
  await expect(host.locator("#lobby")).toBeHidden({ timeout: 8000 });
  await expect(host.locator("#hud .line")).toHaveCount(2);

  // Tilting the phone turns its on-screen wheel (the steering value is what gets sent).
  await setPose(ada, 20, -60); // landscape, turned about 23°
  await expect(ada.locator("#wheel")).not.toHaveAttribute("style", /rotate\(0deg\)/);
  await expect(ada.locator("#wheel")).toHaveAttribute("style", /rotate\(-?\d+(\.\d+)?deg\)/);

  // The other phone hears about the race too.
  await expect(bo.locator("#big")).not.toHaveText("");

  expect(app.errors).toEqual([]);
});
