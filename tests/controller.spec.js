// The phone controller on its own: calibration, settings and steering feel.
import { test, expect, tilt } from "./helpers.js";

// Keeps sending the same orientation reading (like a phone held still) for `ms`.
async function holdTilt(page, beta, gamma, ms) {
  const end = Date.now() + ms;
  while (Date.now() < end) {
    await tilt(page, beta, gamma);
    await page.waitForTimeout(40);
  }
}

const wheelDeg = async (page) => {
  const style = await page.locator("#wheel").getAttribute("style");
  return Number(/rotate\((-?[\d.]+)deg\)/.exec(style)?.[1] ?? NaN);
};

test("calibration makes the way you hold the phone count as straight ahead", async ({ app }) => {
  const { code } = await app.host();
  const phone = await app.join(code, "Cal");

  // Landscape phone tipped back a little (gamma -60). While "Hold your phone like a wheel"
  // shows, hold it turned about 17° (beta 15).
  await expect(phone.locator("#calibrate")).toBeVisible();
  await holdTilt(phone, 15, -60, 1700);
  await expect(phone.locator("#calibrate")).toBeHidden();

  // That same pose now steers straight…
  await holdTilt(phone, 15, -60, 300);
  expect(Math.abs(await wheelDeg(phone))).toBeLessThan(3);
  // …and turning further from it steers.
  await holdTilt(phone, 40, -60, 300);
  expect(Math.abs(await wheelDeg(phone))).toBeGreaterThan(20);

  // The center is remembered on this device.
  expect(Number(await phone.evaluate(() => localStorage.getItem("ca-center")))).not.toBe(0);

  // Re-center shows the hold prompt again.
  await phone.locator("#recenter").tap();
  await expect(phone.locator("#calibrate")).toBeVisible();
  expect(app.errors).toEqual([]);
});
