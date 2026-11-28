// Lagoon Links: picking it in the host lobby, aiming on the phone's map and putting by pulling back
// or with the power meter, keyboard golfers, and a game played to its results.
import { test, expect } from "./helpers.js";

const ball = (host, pid) => host.evaluate((id) => {
  const g = window.__couch.race;
  const p = id ? g.players.get(id) : [...g.players.values()].find((q) => q.kind === "phone");
  return p && { aim: p.aim, strokes: p.strokes, x: p.ball.x, z: p.ball.z, state: p.ball.state };
}, pid);

// Skips the fly-over before the hole: the test's software graphics chip draws the island slowly,
// and the game never runs more than a tenth of a second per drawn frame.
async function skipIntro(host) {
  await expect.poll(() => host.evaluate(() => {
    const g = window.__couch.race;
    if (g.phase === "intro") g.timer = 99;
    return g.phase;
  }), { timeout: 40000 }).toBe("play");
}

// Presses the PUTT pad, drags down `dy` pixels and lets go.
async function pullBack(phone, dy) {
  await phone.evaluate((dy) => {
    const el = document.querySelector("#putt-pad");
    const r = el.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.top + r.height * 0.2;
    const ev = (type, k) => el.dispatchEvent(new PointerEvent(type, { pointerId: 7, clientX: x, clientY: y + dy * k, bubbles: true }));
    ev("pointerdown", 0);
    for (let i = 1; i <= 6; i++) ev("pointermove", i / 6);
    ev("pointerup", 1);
  }, dy);
}

test("the host switches to Lagoon Links; a phone aims on the map and putts, and screens follow", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const screen = await app.screen(code);
  const ada = await app.join(code, "Ada");

  await host.locator('[data-game="lagoon-links"]').click();
  await expect(host.locator("#lobby-game-name")).toHaveText("Lagoon Links");
  await expect(host.locator("#start")).toHaveText("Tee off");
  await expect(host).toHaveURL(/game=lagoon-links/);
  await host.locator('select[data-setting="bots"]').selectOption("1");
  // The phone swaps to the putter and only offers colours.
  await expect(ada.locator("body")).toHaveAttribute("data-layout", "putt");
  await expect(ada.locator(".car-choice").first()).toBeHidden();
  await expect(screen.locator("body")).toHaveAttribute("data-game", "lagoon-links");

  await ada.locator(".ready-btn").tap();
  // The 3D island is built when the host switches games: slow on the test's software GPU.
  await expect(host.locator("#lobby")).toBeHidden({ timeout: 25000 });
  await expect(ada.locator("#hole-map")).toBeVisible();
  await skipIntro(host);
  await expect(ada.locator("#big")).toHaveText("Your putt", { timeout: 15000 });
  await expect(ada.locator("#sub")).toHaveText("Putt 1 · Par 2 · Putts left: 6");
  await expect(ada.locator("#putt-pad")).toBeEnabled();

  // Point at the top right of the map: the big screen's aim turns that way (right of straight up).
  await ada.evaluate(() => {
    const el = document.querySelector("#hole-map");
    const r = el.getBoundingClientRect();
    el.dispatchEvent(new PointerEvent("pointerdown", { pointerId: 3, clientX: r.right - 20, clientY: r.top + 20, bubbles: true }));
    el.dispatchEvent(new PointerEvent("pointerup", { pointerId: 3, clientX: r.right - 20, clientY: r.top + 20, bubbles: true }));
  });
  await expect.poll(async () => (await ball(host)).aim, { timeout: 5000 }).toBeGreaterThan(0.2);
  // ◀ turns it back a little.
  const aimed = (await ball(host)).aim;
  await ada.locator("#putt-left").dispatchEvent("pointerdown", { pointerId: 4 });
  await ada.locator("#putt-left").dispatchEvent("pointerup", { pointerId: 4 });
  await expect.poll(async () => (await ball(host)).aim, { timeout: 5000 }).toBeLessThan(aimed);
  await expect(ada.locator("#putt-aim-readout")).toHaveText(/° right/);

  // Pull back and let go: the ball rolls, and the phone waits for it.
  const before = await ball(host);
  await pullBack(ada, 120);
  await expect.poll(async () => (await ball(host)).strokes, { timeout: 5000 }).toBe(1);
  await expect.poll(async () => { const b = await ball(host); return Math.hypot(b.x - before.x, b.z - before.z); }, { timeout: 5000 }).toBeGreaterThan(0.3);
  await expect(ada.locator("#putt-pad")).toBeDisabled();

  // Everyone's strokes, on the big screen and the remote one.
  await expect(host.locator("#hud .links-board li", { hasText: "Ada" })).toBeVisible();
  await expect(screen.locator("#hud .links-board li", { hasText: "Ada" })).toBeVisible({ timeout: 10000 });
  expect(app.errors).toEqual([]);
});

test("the putt setting offers swinging, pulling back and a power meter", async ({ app }) => {
  const { page: host, code } = await app.host("&game=lagoon-links&debug");
  const ada = await app.join(code, "Ada");
  await expect(ada.locator("body")).toHaveAttribute("data-layout", "putt");
  await ada.locator("#open-settings").tap();
  await expect(ada.locator("#steer-legend")).toHaveText("Putt with");
  await expect(ada.locator("#mode-buttons-label")).toHaveText("Power meter");
  await ada.locator('input[name="mode"][value="buttons"]').check();
  await ada.locator("#close-settings").tap();
  await host.locator('select[data-setting="bots"]').selectOption("0");
  await ada.locator(".ready-btn").tap();
  await skipIntro(host);
  await expect(ada.locator("#big")).toHaveText("Your putt", { timeout: 15000 });
  await expect(ada.locator("#putt-pad")).toHaveAttribute("data-mode", "meter");
  await expect(ada.locator(".putt-pad-title")).toHaveText("HOLD");
  // Hold while the bar sweeps, then let go.
  await ada.locator("#putt-pad").dispatchEvent("pointerdown", { pointerId: 5 });
  await expect(ada.locator("#putt-far")).toHaveText(/%/);
  await ada.waitForTimeout(500);
  await ada.locator("#putt-pad").dispatchEvent("pointerup", { pointerId: 5 });
  await expect.poll(async () => (await ball(host)).strokes, { timeout: 5000 }).toBe(1);
  expect(app.errors).toEqual([]);
});

test("keyboard golfers and computer golfers play a game through to the results", async ({ app }) => {
  const { page: host } = await app.host("&game=lagoon-links&debug");
  await host.locator("#add-keyboard").click();
  await expect(host.locator("#keys-hint")).toContainText("to putt");
  await host.locator('select[data-setting="bots"]').selectOption("2");
  await host.locator('select[data-setting="holes"]').selectOption("3");
  await host.locator("#start").click();
  await expect(host.locator("#lobby")).toBeHidden({ timeout: 25000 });
  await expect(host.locator("#countdown")).toContainText("Hole 1");
  await skipIntro(host);

  // ← → turn Keys 1's aim; hold ↑ and let go to putt.
  const before = await ball(host, "kb1");
  await host.keyboard.down("ArrowLeft");
  await expect.poll(async () => before.aim - (await ball(host, "kb1")).aim, { timeout: 5000 }).toBeGreaterThan(0.05);
  await host.keyboard.up("ArrowLeft");
  await host.keyboard.down("ArrowUp");
  await host.waitForTimeout(500);
  await host.keyboard.up("ArrowUp");
  await expect.poll(async () => (await ball(host, "kb1")).strokes, { timeout: 5000 }).toBe(1);

  // Skip ahead: run each hole's clock out, so the game moves on to the scorecard and the next hole.
  for (let n = 1; n <= 3; n++) {
    await skipIntro(host);
    await host.evaluate(() => { const g = window.__couch.race; g.settings.time = 1; });
    await expect.poll(() => host.evaluate(() => window.__couch.race.phase), { timeout: 20000 }).not.toBe("play");
    await host.evaluate(() => { const g = window.__couch.race; if (g.phase === "scorecard") g.timer = 99; });
  }
  await expect(host.locator("#results")).toBeVisible({ timeout: 20000 });
  await expect(host.locator("#results")).toContainText("Keys 1");
  expect(app.errors).toEqual([]);
});
