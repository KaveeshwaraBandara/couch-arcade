// Saucer Sumo: picking it in the host lobby, driving, dashing and bracing from a phone, keyboard
// players, and a game played to its results.
import { test, expect } from "./helpers.js";

// Puts a thumb down on the phone's drive area and slides it (dx, dy) pixels; `lift` lets go.
async function stick(phone, dx, dy, { lift = false } = {}) {
  await phone.evaluate(({ dx, dy, lift }) => {
    const el = document.querySelector("#arena-stick");
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height / 2;
    const ev = (type, k) => el.dispatchEvent(new PointerEvent(type, { pointerId: 9, clientX: x + dx * k, clientY: y + dy * k, bubbles: true }));
    ev("pointerdown", 0);
    for (let i = 1; i <= 6; i++) ev("pointermove", i / 6);
    if (lift) ev("pointerup", 1);
  }, { dx, dy, lift });
}

const saucer = (host, pid) => host.evaluate((id) => {
  const g = window.__couch.race;
  const s = g.saucers.find((x) => x.pid === (id ?? g.order[0]));
  return s && { x: s.x, z: s.z, vx: s.vx, vz: s.vz, dashCd: s.dashCd, bracing: s.bracing, alive: s.alive };
}, pid);

test("the host switches to Saucer Sumo; a phone drives, dashes and braces, and screens follow", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const screen = await app.screen(code);
  const ada = await app.join(code, "Ada");

  await host.locator('[data-game="saucer-sumo"]').click();
  await expect(host.locator("#lobby-game-name")).toHaveText("Saucer Sumo");
  await expect(host.locator("#start")).toHaveText("Start the fight");
  await expect(host).toHaveURL(/game=saucer-sumo/);
  await host.locator('select[data-setting="bots"]').selectOption("1");
  // The phone swaps to the arena gamepad and only offers colours.
  await expect(ada.locator("body")).toHaveAttribute("data-layout", "arena");
  await expect(ada.locator(".car-choice").first()).toBeHidden();
  await expect(ada.locator("#big")).toHaveText("Pick your colour");
  await expect(screen.locator("body")).toHaveAttribute("data-game", "saucer-sumo");

  await ada.locator(".ready-btn").tap();
  // The 3D arena is built when the host switches games: slow on the test's software GPU.
  await expect(host.locator("#lobby")).toBeHidden({ timeout: 25000 });
  await expect(ada.locator("#arena-stick")).toBeVisible();
  await expect(ada.locator("#big")).toHaveText("You're in!", { timeout: 15000 });
  await expect(ada.locator("#sub")).toHaveText("Round wins: 0 of 3 · Knock‑outs: 0");

  // Slide the thumb to the right: the saucer drives right.
  const before = await saucer(host);
  await stick(ada, 90, 0);
  await expect.poll(async () => (await saucer(host)).x - before.x, { timeout: 5000 }).toBeGreaterThan(0.5);
  await stick(ada, 0, 0, { lift: true });

  // DASH: the saucer dashes, and the phone shows it recharging.
  await ada.locator("#arena-dash").dispatchEvent("pointerdown", { pointerId: 2 });
  await ada.locator("#arena-dash").dispatchEvent("pointerup", { pointerId: 2 });
  await expect.poll(async () => (await saucer(host)).dashCd, { timeout: 5000 }).toBeGreaterThan(0);
  await expect(ada.locator("#arena-dash")).toHaveClass(/cooling/);

  // BRACE while held.
  await ada.locator("#arena-brace").dispatchEvent("pointerdown", { pointerId: 3 });
  await expect.poll(async () => (await saucer(host)).bracing, { timeout: 5000 }).toBe(true);
  await ada.locator("#arena-brace").dispatchEvent("pointerup", { pointerId: 3 });
  await expect.poll(async () => (await saucer(host)).bracing, { timeout: 5000 }).toBe(false);

  // Everyone's round wins, on the big screen and the remote one.
  await expect(host.locator("#hud .sumo-board li", { hasText: "Ada" })).toBeVisible();
  await expect(screen.locator("#hud .sumo-board li", { hasText: "Ada" })).toBeVisible({ timeout: 10000 });
  expect(app.errors).toEqual([]);
});

test("the drive setting offers stick, tilt and an 8-way pad", async ({ app }) => {
  const { page: host, code } = await app.host("&game=saucer-sumo&debug");
  const ada = await app.join(code, "Ada");
  await expect(ada.locator("body")).toHaveAttribute("data-layout", "arena");
  await ada.locator("#open-settings").tap();
  await expect(ada.locator("#steer-legend")).toHaveText("Drive with");
  await ada.locator('input[name="mode"][value="buttons"]').check();
  await ada.locator("#close-settings").tap();
  await host.locator('select[data-setting="bots"]').selectOption("1");
  await ada.locator(".ready-btn").tap();
  await expect(ada.locator("#arena-dpad")).toBeVisible({ timeout: 25000 });
  await expect(ada.locator("#big")).toHaveText("You're in!", { timeout: 15000 });
  // Press the pad's top: the saucer heads away from the camera (toward smaller z).
  const before = await saucer(host);
  await ada.evaluate(() => {
    const el = document.querySelector("#arena-dpad");
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 4, clientX: r.left + r.width / 2, clientY: r.top + 8, bubbles: true }));
  });
  await expect(ada.locator("#arena-dpad")).toHaveAttribute("data-dir", "2");
  await expect.poll(async () => before.z - (await saucer(host)).z, { timeout: 5000 }).toBeGreaterThan(0.5);
  expect(app.errors).toEqual([]);
});

test("keyboard players and computer players play a game through to the results", async ({ app }) => {
  const { page: host } = await app.host("&game=saucer-sumo&debug");
  await host.locator("#add-keyboard").click();
  await expect(host.locator("#keys-hint")).toContainText("to dash");
  await host.locator('select[data-setting="bots"]').selectOption("2");
  await host.locator('select[data-setting="wins"]').selectOption("2");
  await host.locator("#start").click();
  await expect(host.locator("#lobby")).toBeHidden({ timeout: 25000 });
  await expect(host.locator("#countdown")).toContainText("Round 1");
  await expect.poll(() => host.evaluate(() => window.__couch.race.phase), { timeout: 15000 }).toBe("fight");

  // Arrow keys drive Keys 1's saucer.
  const before = await saucer(host, "kb1");
  await host.keyboard.down("ArrowLeft");
  await expect.poll(async () => before.x - (await saucer(host, "kb1")).x, { timeout: 5000 }).toBeGreaterThan(0.5);
  await host.keyboard.up("ArrowLeft");

  // Skip ahead: the arena crumbles away to its middle, and the round ends.
  await host.evaluate(() => { window.__couch.race.roundTime = 80; });
  await expect(host.locator("#countdown")).toHaveText(/wins the round!|a draw!/, { timeout: 20000 });
  // Then let a computer player win the game.
  await host.evaluate(() => {
    const g = window.__couch.race;
    g.players.get("bot1").wins = g.settings.wins;
  });
  await expect(host.locator("#results")).toBeVisible({ timeout: 20000 });
  await expect(host.locator("#results .podium .p1 .who")).toHaveText("Zip");
  await expect(host.locator("#results .results-list li").first()).toContainText(/2 rounds|\d rounds?/);
  await expect(host.locator("#results .podium img.saucer-icon").first()).toHaveAttribute("src", /^data:image\/png/);
  expect(app.errors).toEqual([]);
});
