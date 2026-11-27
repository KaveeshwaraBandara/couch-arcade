// Captions for sound cues on the big screen: off at first, then words for what you'd hear.
import { test, expect } from "./helpers.js";

test("captions show the sound cues when switched on, and stay on", async ({ app }) => {
  const { page: host } = await app.host("&game=strike-night&debug");
  const button = host.locator("#captions-toggle");
  const captions = host.locator("#captions");
  await expect(button).toHaveText("Captions: off");
  await button.click();
  await expect(button).toHaveText("Captions: on");
  await expect(button).toHaveAttribute("aria-pressed", "true");

  await host.locator("#add-keyboard").click();
  await host.locator("#start").click();
  await expect(captions).toContainText("[Ding: Keys 1's turn]");
  await host.keyboard.down("ArrowUp");
  await host.waitForTimeout(400);
  await host.keyboard.up("ArrowUp");
  await expect(captions).toContainText("[Ball rumbles down the lane]");
  await expect(captions).toContainText(/\[(Pin clatter|Pins crash \(\d+\)|Gutter clunk)\]/, { timeout: 12_000 });

  await host.reload();
  await expect(button).toHaveText("Captions: on");
  expect(app.errors).toEqual([]);
});
