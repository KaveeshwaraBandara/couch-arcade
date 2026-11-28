// Strike Night: picking it in the host lobby, bowling from a phone and from the keyboard.
import { test, expect } from "./helpers.js";

// Slides a finger across the phone's little lane: `share` of its width to the right.
async function dragLane(phone, share) {
  await phone.evaluate((k) => {
    const el = document.querySelector("#lane-strip");
    const r = el.getBoundingClientRect();
    const ev = (type, x) => el.dispatchEvent(new PointerEvent(type, { pointerId: 5, clientX: x, clientY: r.top + r.height / 2, bubbles: true }));
    ev("pointerdown", r.left + r.width / 2);
    for (let i = 1; i <= 8; i++) ev("pointermove", r.left + r.width / 2 + (r.width * k * i) / 8);
    ev("pointerup", r.left + r.width / 2 + r.width * k);
  }, share);
}

// Swipes up the bowling pad as quickly as a thumb does (`steps` moves 12 ms apart; 0 is a tap).
async function flick(phone, { steps = 10 } = {}) {
  await phone.evaluate(async (n) => {
    const pad = document.querySelector("#bowl-pad");
    const r = pad.getBoundingClientRect();
    const x = r.left + r.width / 2, y = r.bottom - 10, dy = (r.height - 20) / 10;
    const ev = (type, i) => pad.dispatchEvent(new PointerEvent(type, { pointerId: 6, clientX: x, clientY: y - i * dy, bubbles: true }));
    ev("pointerdown", 0);
    for (let i = 1; i <= n; i++) {
      await new Promise((done) => setTimeout(done, 12));
      ev("pointermove", i);
    }
    ev("pointerup", n);
  }, steps);
}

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
  // The 3D bowling centre is built when the host switches games: slow on the test's software GPU.
  await expect(host.locator("#lobby")).toBeHidden({ timeout: 25000 });
  await expect(ada.locator("#big")).toHaveText("Your turn!");
  // This test phone sends no motion, so it bowls with a flick. First line up: drag the little lane.
  await expect(ada.locator("#bowl-pad")).toHaveAttribute("data-mode", "flick");
  await expect(ada.locator("#bowl-pad")).toBeEnabled();
  await expect(ada.locator("#aim-readout")).toHaveText("Board 20");
  await dragLane(ada, 0.25);
  await expect.poll(() => host.evaluate(() => window.__couch.race.aim)).toBeGreaterThan(0.2);
  await expect(ada.locator("#aim-readout")).not.toHaveText("Board 20");
  // A tap isn't a throw…
  await flick(ada, { steps: 0 });
  await expect(ada.locator("#sub")).toHaveText("Swipe up the pad quickly, then let go.");
  // …a quick swipe up is.
  await flick(ada);
  await expect(ada.locator("#big")).toHaveText("Rolling…");
  await expect(ada.locator("#sub")).toHaveText(/^\d+\.\d km\/h · (Straight|Hook left|Hook right)$/);
  await expect.poll(() => rolls(host), { timeout: 15000 }).toBe(1);
  await expect(ada.locator("#big")).toHaveText(/STRIKE!|SPARE!|\d pins?|Gutter ball|Missed!/);
  // The score sheet shows on the big screen and on the remote screen.
  await expect(host.locator("#hud .sheet-row", { hasText: "Ada" })).toBeVisible();
  await expect(screen.locator("#hud .sheet-row", { hasText: "Ada" })).toBeVisible();
  await expect(screen.locator("#hud .rack-mini")).toHaveAttribute("aria-label", /Pins standing|No pins/);
  expect(app.errors).toEqual([]);
});

test("buttons mode: pick a hook, hold the pad while the bar fills, let go", async ({ app }) => {
  const { page: host, code } = await app.host("&game=strike-night&debug");
  const ada = await app.join(code, "Ada");
  await ada.locator("#open-settings").tap();
  await expect(ada.locator("#steer-legend")).toHaveText("Bowl with");
  await expect(ada.locator('input[name="mode"][value="tilt"]')).toBeDisabled(); // no motion sensor here
  await ada.locator('input[name="mode"][value="buttons"]').check();
  await ada.locator("#close-settings").tap();
  await expect(ada.locator("#bowl-pad")).toHaveAttribute("data-mode", "buttons");
  await ada.locator(".ready-btn").tap();
  await expect(ada.locator("#big")).toHaveText("Your turn!", { timeout: 8000 });
  await ada.locator("#curve-pick label", { hasText: "Hook left" }).tap();
  await ada.locator("#bowl-pad").dispatchEvent("pointerdown", { pointerId: 1 });
  await ada.waitForTimeout(400);
  await ada.locator("#bowl-pad").dispatchEvent("pointerup", { pointerId: 1 });
  await expect.poll(() => rolls(host), { timeout: 15000 }).toBe(1);
  expect(await host.evaluate(() => window.__couch.race.ball?.curve ?? null)).toBeLessThan(0);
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
