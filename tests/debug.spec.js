// ?debug shows an FPS counter and exposes the race for scripted checks.
import { test, expect } from "./helpers.js";

test("?debug shows an FPS counter; without it there is none", async ({ app }) => {
  const { page } = await app.host("&debug");
  await expect(page.locator(".fps")).toHaveAttribute("data-fps", /\d/);
  expect(await page.evaluate(() => window.__couch.race.phase)).toBe("lobby");

  const plain = await app.host();
  await plain.page.waitForTimeout(1000);
  await expect(plain.page.locator(".fps")).toHaveCount(0);
  expect(await plain.page.evaluate(() => window.__couch)).toBeUndefined();
  expect(app.errors).toEqual([]);
});
