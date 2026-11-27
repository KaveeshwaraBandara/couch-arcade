// Power-ups through a real phone: the USE button shows the held item, and tapping it uses it.
import { test, expect, startSensor, hostSees } from "./helpers.js";

test("a phone shows its item and uses it with USE", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const phone = await app.join(code, "Zap");
  await startSensor(phone);
  await hostSees(host, "Zap");
  await host.keyboard.press("Enter");
  await expect.poll(() => host.evaluate(() => window.__couch.race.phase), { timeout: 30_000 }).toBe("racing");
  await expect(phone.locator("#use")).toBeHidden();

  // Hand the phone's car a shield, as if it had driven through an item box. (Found by kind:
  // bots join the race too, so it isn't always the first car.)
  await host.evaluate(() => { [...window.__couch.race.cars.values()].find((c) => c.kind === "phone").item = "shield"; });
  await expect(phone.locator("#use")).toBeVisible();
  await expect(phone.locator("#use")).toContainText("Shield");

  await phone.locator("#use").tap();
  await expect.poll(() => host.evaluate(() => [...window.__couch.race.cars.values()].find((c) => c.kind === "phone").shield)).toBeGreaterThan(0);
  await expect(phone.locator("#use")).toBeHidden();
  expect(app.errors).toEqual([]);
});
