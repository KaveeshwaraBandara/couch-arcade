// Strike Night: picking it in the host lobby, bowling from a phone and from the keyboard.
import { test, expect } from "./helpers.js";

const rolls = (host, pid) => host.evaluate((id) => {
  const players = [...window.__couch.race.players.values()];
  return (id ? window.__couch.race.players.get(id) : players[0]).rolls.length;
}, pid);

test("the host switches to Strike Night; phones and screens follow, and a phone bowls", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const screen = await app.screen(code);
  const ada = await app.join(code, "Ada");
  await expect(ada.locator(".car-choice").first()).toBeVisible(); // Tilt Racers: pick a car
  await expect(screen.locator("#players")).toContainText("Ada");

  await host.locator('[data-game="strike-night"]').click();
  await expect(host.locator("#lobby-game-name")).toHaveText("Strike Night");
  await expect(host.locator("#start")).toHaveText("Start bowling");
  await expect(host).toHaveURL(/game=strike-night/);
  // The phone swaps the steering wheel for the bowling pad, and only offers colours.
  await expect(ada.locator("body")).toHaveAttribute("data-layout", "bowl");
  await expect(ada.locator(".car-choice").first()).toBeHidden();
  await expect(ada.locator("#big")).toHaveText("Pick your colour");
  // The remote screen switches game too, and still lists the player.
  await expect(screen.locator("body")).toHaveAttribute("data-game", "strike-night");
  await expect(screen.locator("#players")).toContainText("Ada");

  await ada.locator(".ready-btn").tap();
  await expect(host.locator("#lobby")).toBeHidden({ timeout: 8000 });
  await expect(ada.locator("#big")).toHaveText("Your turn!");
  // This test phone sends no motion, so it's in buttons mode: hold the pad, then let go.
  await expect(ada.locator("#bowl-pad")).toBeEnabled();
  await ada.locator("#bowl-pad").dispatchEvent("pointerdown", { pointerId: 1 });
  await ada.waitForTimeout(400);
  await ada.locator("#bowl-pad").dispatchEvent("pointerup", { pointerId: 1 });
  await expect.poll(() => rolls(host), { timeout: 15000 }).toBe(1);
  await expect(ada.locator("#big")).toHaveText(/STRIKE!|SPARE!|\d pins?|Gutter ball|Missed!/);
  // The score sheet shows on the big screen and on the remote screen.
  await expect(host.locator("#hud .sheet-row", { hasText: "Ada" })).toBeVisible();
  await expect(screen.locator("#hud .sheet-row", { hasText: "Ada" })).toBeVisible();
  await expect(screen.locator("#hud .rack-mini")).toHaveAttribute("aria-label", /Pins standing|No pins/);
  expect(app.errors).toEqual([]);
});

test("a keyboard player aims, fills the power meter and bowls", async ({ app }) => {
  const { page: host } = await app.host("&game=strike-night&debug");
  await expect(host.locator("#lobby-game-name")).toHaveText("Strike Night");
  await host.locator("#add-keyboard").click();
  await expect(host.locator("#keys-hint")).toContainText("to aim");
  await host.locator("#start").click();
  await expect(host.locator("#lobby")).toBeHidden();
  await expect(host.locator("#countdown")).toContainText("Keys 1's turn");

  await host.keyboard.down("ArrowLeft");
  await host.waitForTimeout(300);
  await host.keyboard.up("ArrowLeft");
  expect(await host.evaluate(() => window.__couch.race.aim)).toBeLessThan(0);
  await host.keyboard.down("ArrowUp");
  await expect(host.locator("#hud .power")).toBeVisible();
  await host.waitForTimeout(500);
  await host.keyboard.up("ArrowUp");
  await expect.poll(() => rolls(host, "kb1"), { timeout: 15000 }).toBe(1);
  await expect(host.locator("#hud .power")).toHaveCount(0);
  expect(app.errors).toEqual([]);
});
