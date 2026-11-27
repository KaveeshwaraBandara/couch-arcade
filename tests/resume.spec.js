// Reloading the host page mid-race: the race carries on, and nobody has to scan again.
import { test, expect, startSensor, hostSees } from "./helpers.js";

test("the host page reloads mid-race and everyone carries on", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  await host.locator('select[data-setting="grid"]').selectOption("4");
  const phone = await app.join(code, "Ada");
  await startSensor(phone);
  const screen = await app.screen(code);
  await hostSees(host, "Ada");
  await host.keyboard.press("Enter");
  await expect.poll(() => host.evaluate(() => window.__couch.race.phase), { timeout: 30_000 }).toBe("racing");
  await host.waitForTimeout(2000);
  const before = await host.evaluate(() => {
    const r = window.__couch.race;
    return { time: r.time, cars: r.cars.size, progress: [...r.cars.values()][0].progress };
  });

  await host.reload();

  // Same room, same race, same cars, a little further on.
  await expect(host.locator("#room-code")).toHaveText(code);
  await expect.poll(() => host.evaluate(() => window.__couch.race.phase)).toBe("racing");
  const after = await host.evaluate(() => {
    const r = window.__couch.race;
    return { time: r.time, cars: r.cars.size, progress: [...r.cars.values()][0].progress };
  });
  expect(after.cars).toBe(before.cars);
  expect(after.time).toBeGreaterThanOrEqual(before.time - 1.1); // saved at most a second before the reload
  // The phone is still in, without rejoining, and its screen keeps updating.
  await expect.poll(() => host.evaluate(() => [...window.__couch.race.cars.values()][0].connected)).toBe(true);
  await expect(phone.locator("#big")).toHaveText(/of 4/);
  await expect(host.locator("#hud .line")).toHaveCount(4);
  // The far-away screen picks the race back up too.
  await expect(screen.locator("#link")).toContainText(/Live/, { timeout: 15_000 });
  expect(app.errors).toEqual([]);
});

test("the host page reloads mid-bowling and the score sheet carries on", async ({ app }) => {
  const { page: host } = await app.host("&game=strike-night&debug");
  await host.locator("#add-keyboard").click();
  await host.locator("#start").click();
  await host.keyboard.down("ArrowUp");
  await host.waitForTimeout(400);
  await host.keyboard.up("ArrowUp");
  const sheet = () => host.evaluate(() => {
    const g = window.__couch.race;
    return { rolls: g.players.get("kb1")?.rolls, frame: g.turnFrame, bowling: ["intro", "aim"].includes(g.phase) };
  });
  await expect.poll(async () => (await sheet()).rolls?.length, { timeout: 15_000 }).toBe(1);
  await expect.poll(async () => (await sheet()).bowling, { timeout: 10_000 }).toBe(true);
  const before = await sheet();
  await host.waitForTimeout(1200); // it saves once a second

  await host.reload();
  await expect(host.locator("#lobby-game-name")).toHaveText("Strike Night");
  await expect(host.locator("#lobby")).toBeHidden();
  expect(await sheet()).toEqual(before);
  await expect(host.locator("#hud .sheet-row", { hasText: "Keys 1" })).toBeVisible();
  expect(app.errors).toEqual([]);
});
