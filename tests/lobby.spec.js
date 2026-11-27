// The ready-up lobby: pick a car and colour, tap READY, and the race starts when everyone's ready.
import { test, expect } from "./helpers.js";

const card = (host, name) => host.locator("#players li", { hasText: name });

test("ready-up: colours are unique, everyone ready starts the race, un-ready cancels", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const ada = await app.join(code, "Ada");
  const bo = await app.join(code, "Bo");
  await expect(card(host, "Ada")).toContainText("Choosing");
  await expect(card(host, "Ada").locator(".ping")).toHaveText(/\d+ ms/, { timeout: 8000 }); // the phone's ping
  await expect(ada.locator("#picker")).toBeVisible();
  await expect(ada.locator("#start-race")).toBeHidden(); // in the lobby phones use READY

  // Ada picks Green; on Bo's phone Green is now marked taken and can't be tapped.
  await ada.locator('.swatch[aria-label="Green"]').tap();
  await expect(ada.locator('.swatch[data-color="3"]')).toHaveAttribute("aria-pressed", "true");
  await expect(bo.locator('.swatch[data-color="3"]')).toBeDisabled();
  await expect(bo.locator('.swatch[data-color="3"]')).toHaveClass(/taken/);

  // Car shape choices come back from the host.
  await ada.locator('.car-choice[data-model="4"]').tap();
  await expect(ada.locator('.car-choice[data-model="4"]')).toHaveAttribute("aria-pressed", "true");
  expect(await host.evaluate(() => window.__couch.race.cars.size)).toBe(2);

  // Ada is ready; Bo isn't yet.
  await ada.locator(".ready-btn").tap();
  await expect(card(host, "Ada")).toContainText("Ready");
  await expect(host.locator("#ready-status")).toContainText("1 of 2 ready");
  await expect(ada.locator("#big")).toHaveText("You're ready!");
  await expect(ada.locator('.swatch[data-color="0"]')).toBeDisabled(); // locked while ready

  // Bo readies: the countdown to start begins…
  await bo.locator(".ready-btn").tap();
  await expect(host.locator("#ready-status")).toContainText("Starting in");
  await expect(bo.locator("#big")).toContainText("Starting in");
  // …and Ada changing her mind cancels it.
  await ada.locator(".ready-btn").tap();
  await expect(host.locator("#ready-status")).toContainText("1 of 2 ready");
  await host.waitForTimeout(3500);
  expect(await host.evaluate(() => window.__couch.race.phase)).toBe("lobby");

  // Ready again: the race starts about 3 seconds later, on its own.
  await ada.locator(".ready-btn").tap();
  await expect(host.locator("#lobby")).toBeHidden({ timeout: 6000 });
  await expect(ada.locator("#picker")).toBeHidden();
  expect(app.errors).toEqual([]);
});

test("the host can force-start, and phones can restart from the results", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const ada = await app.join(code, "Ada");
  await expect(card(host, "Ada")).toContainText("Choosing");

  // Nobody's ready, but the host presses Start race.
  await host.locator("#start").click();
  await expect(host.locator("#lobby")).toBeHidden();

  // Jump to the end of the race.
  await expect.poll(() => host.evaluate(() => window.__couch.race.phase), { timeout: 30_000 }).toBe("racing");
  await host.evaluate(() => {
    const race = window.__couch.race;
    for (const c of race.cars.values()) c.progress = race.track.n * 3 - 1;
  });
  await expect(host.locator("#results")).toBeVisible({ timeout: 8000 });

  // From the results, a phone can start the next race.
  await expect(ada.locator("#start-race")).toBeVisible();
  await ada.locator("#start-race").tap();
  await expect(host.locator("#results")).toBeHidden();
  await expect.poll(() => host.evaluate(() => window.__couch.race.phase)).toMatch(/countdown|racing/);
  expect(app.errors).toEqual([]);
});

test("phones vote for the track; the most-voted one is raced", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const ada = await app.join(code, "Ada");
  const bo = await app.join(code, "Bo");
  await expect(host.locator('.track-card[aria-pressed="true"]')).toContainText("Sunny Speedway");

  await ada.locator('.track-choice[data-track="figure8"]').tap();
  await bo.locator('.track-choice[data-track="figure8"]').tap();
  await expect(host.locator('.track-card[aria-pressed="true"]')).toContainText("Crossover Bridge");
  await expect(host.locator('.track-card[aria-pressed="true"] .votes')).toHaveText("2 votes");
  await expect(ada.locator('.track-choice[data-track="figure8"]')).toHaveAttribute("aria-pressed", "true");

  // The host's click is one vote: not enough to beat two phones.
  await host.locator(".track-card", { hasText: "Twisty Woods" }).click();
  await expect(host.locator('.track-card[aria-pressed="true"]')).toContainText("Crossover Bridge");

  await host.locator("#start").click();
  await expect.poll(() => host.evaluate(() => window.__couch.race.track.id)).toBe("figure8");
  await expect.poll(() => host.evaluate(() => window.__couch.race.votes.size)).toBe(0); // fresh vote next time
  expect(app.errors).toEqual([]);
});

test("the host's catch-up setting is used by the race and remembered", async ({ app }) => {
  const { page: host } = await app.host("&debug");
  await expect(host.locator('select[data-setting="catchUp"]')).toHaveValue("low");
  await host.locator('select[data-setting="catchUp"]').selectOption("high");
  expect(await host.evaluate(() => window.__couch.race.settings.catchUp)).toBe("high");
  await host.reload();
  await expect(host.locator('select[data-setting="catchUp"]')).toHaveValue("high");
  expect(await host.evaluate(() => window.__couch.race.settings.catchUp)).toBe("high");
  expect(app.errors).toEqual([]);
});

test("bots fill empty grid slots when the race starts, and they drive", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  await host.locator('select[data-setting="grid"]').selectOption("4");
  await host.locator('select[data-setting="botSkill"]').selectOption("hard");
  await app.join(code, "Ada");
  await expect(host.locator("#players li")).toHaveCount(1); // no bots in the lobby

  await host.locator("#start").click();
  const cars = () => host.evaluate(() => [...window.__couch.race.cars.values()].map((c) => ({ kind: c.kind, v: c.v, skill: c.bot?.skill })));
  await expect.poll(async () => (await cars()).length).toBe(4);
  expect((await cars()).filter((c) => c.kind === "bot").every((c) => c.skill === "hard")).toBe(true);
  await expect.poll(() => host.evaluate(() => window.__couch.race.phase), { timeout: 30_000 }).toBe("racing");
  await expect.poll(async () => (await cars()).filter((c) => c.kind === "bot" && c.v > 150).length, { timeout: 15_000 }).toBe(3);
  await expect(host.locator("#hud .line")).toHaveCount(4);
  expect(app.errors).toEqual([]);
});

test("keyboard shortcuts on the big screen work and are shown", async ({ app }) => {
  const { page: host } = await app.host();
  await expect(host.locator(".shortcuts")).toContainText("Enter");
  await host.keyboard.press("KeyK");
  await expect(card(host, "Keys 1")).toContainText("Keyboard");
  const before = await host.locator("#sound-toggle").textContent();
  await host.keyboard.press("KeyM");
  await expect(host.locator("#sound-toggle")).not.toHaveText(before);
  // Shortcuts don't fire while choosing in a menu.
  await host.locator('select[data-setting="grid"]').focus();
  await host.keyboard.press("KeyK");
  await expect(host.locator("#players li")).toHaveCount(1);
  expect(app.errors).toEqual([]);
});

test("from the results, Change track goes back to the lobby's track picker", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  await host.locator('select[data-setting="grid"]').selectOption("0");
  await app.join(code, "Ada");
  await host.locator("#start").click();
  await expect.poll(() => host.evaluate(() => window.__couch.race.phase), { timeout: 30_000 }).toBe("racing");
  await host.evaluate(() => { const r = window.__couch.race; for (const c of r.cars.values()) c.progress = r.track.n * 3 - 1; });
  await expect(host.locator("#results")).toBeVisible({ timeout: 8000 });
  await expect(host.locator("#results button")).toHaveText(["Race again", "Change track", "Back to lobby"]);
  await host.locator("#change-track").click();
  await expect(host.locator("#lobby")).toBeVisible();
  await expect(host.locator(".track-card:focus")).toHaveCount(1);
  expect(app.errors).toEqual([]);
});
