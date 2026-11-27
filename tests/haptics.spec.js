// Phones feel bumps and boosts: vibration patterns where supported, an edge flash on iPhone.
import { test, expect, startSensor, hostSees } from "./helpers.js";

// An Android-like phone whose vibrations we can read back.
const recordVibration = () => {
  window.__vib = [];
  Object.defineProperty(Navigator.prototype, "vibrate", { configurable: true, value: (p) => { window.__vib.push(p); return true; } });
};
// An iPhone-like phone: no vibration API at all.
const noVibration = () => { delete Navigator.prototype.vibrate; };

test("boosts and bumps buzz with their own patterns, or flash the edge without vibration", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const android = await app.join(code, "Droid", { init: recordVibration });
  const iphone = await app.join(code, "Ipho", { init: noVibration });
  await startSensor(android);
  await startSensor(iphone);

  await hostSees(host, "Droid");
  await hostSees(host, "Ipho");
  await host.keyboard.press("Enter"); // the host starts the race
  await expect.poll(() => host.evaluate(() => window.__couch.race.phase), { timeout: 30_000 }).toBe("racing");

  // Boost: the Android phone gets the boost pattern.
  await android.locator("#boost").tap();
  await expect.poll(() => android.evaluate(() => JSON.stringify(window.__vib))).toContain("[60,40,60]");

  // Shove the two cars together on the host: both phones feel the bump.
  await host.evaluate(() => {
    const [a, b] = [...window.__couch.race.cars.values()];
    let n = 0;
    const shove = () => { b.x = a.x + 18; b.y = a.y; if (++n < 20) requestAnimationFrame(shove); };
    shove();
  });
  await expect.poll(() => android.evaluate(() => JSON.stringify(window.__vib))).toContain("[35]");
  await expect(iphone.locator("#flash")).toHaveAttribute("data-kind", "bump");
  await expect(iphone.locator("#flash")).toHaveClass(/\bon\b/);

  // The iPhone's settings explain the flash instead of offering vibration.
  await iphone.locator("#open-settings").tap();
  await expect(iphone.locator("#vibration-label")).toContainText("Flash");
  expect(app.errors).toEqual([]);
});
