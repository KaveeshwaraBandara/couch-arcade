// The phone controller on its own: calibration, settings and steering feel.
import { test, expect, tilt, startSensor, setPose, hostSees } from "./helpers.js";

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

test("the settings sheet switches to buttons, saves choices, and buttons steer", async ({ app }) => {
  const { page: host, code } = await app.host();
  const phone = await app.join(code, "Set");
  await startSensor(phone);
  await expect(phone.locator("#calibrate")).toBeHidden({ timeout: 5000 });
  await hostSees(host, "Set");
  await host.keyboard.press("Enter"); // the host starts the race, so the steering controls show
  await expect(phone.locator("#picker")).toBeHidden();
  await expect(phone.locator("#touch-steer")).toBeHidden(); // has a sensor: tilt mode

  await phone.locator("#open-settings").tap();
  await expect(phone.locator("#settings")).toBeVisible();
  await phone.locator('input[name="mode"][value="buttons"]').check();
  await phone.locator("#vibration").uncheck();
  await phone.locator("#close-settings").tap();
  await expect(phone.locator("#settings")).toBeHidden();

  // Buttons mode: arrows show, Re-center hides, and holding ▶ steers right.
  await expect(phone.locator("#touch-steer")).toBeVisible();
  await expect(phone.locator("#recenter")).toBeHidden();
  const right = await phone.locator("#right").boundingBox();
  await phone.mouse.move(right.x + right.width / 2, right.y + right.height / 2);
  await phone.locator("#right").dispatchEvent("pointerdown");
  await expect(phone.locator("#wheel")).toHaveAttribute("style", /rotate\(90deg\)/);
  await phone.locator("#right").dispatchEvent("pointerup");
  await expect(phone.locator("#wheel")).toHaveAttribute("style", /rotate\(0deg\)/);

  // Saved for next time.
  const saved = JSON.parse(await phone.evaluate(() => localStorage.getItem("ca-pad")));
  expect(saved).toMatchObject({ mode: "buttons", vibration: false });
  await phone.reload();
  await phone.locator("#go").tap();
  await startSensor(phone); // even with a working sensor, the saved choice wins
  await expect(phone.locator("#touch-steer")).toBeVisible(); // rejoins the race in progress
  expect(app.errors).toEqual([]);
});

test("a phone whose sensor is slow to start falls back to buttons, then back to tilt", async ({ app }) => {
  const { page: host, code } = await app.host();
  const phone = await app.join(code, "Slow");
  await hostSees(host, "Slow");
  await host.keyboard.press("Enter"); // race on, so the steering controls show
  await expect(phone.locator("#touch-steer")).toBeVisible({ timeout: 5000 }); // nothing yet: buttons
  await tilt(phone, 0, -60); // the sensor finally reports
  await expect(phone.locator("#touch-steer")).toBeHidden();
  await expect(phone.locator("#calibrate")).toBeVisible();
  expect(app.errors).toEqual([]);
});

test("steering reaches the host's car, and the connection dot shows the ping", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const phone = await app.join(code, "Fast");
  await startSensor(phone);
  // A real ping was timed and shown. (Its colour depends on how busy the test machine is;
  // the thresholds are unit-tested in tests/unit/connection.test.js.)
  await expect(phone.locator("#conn")).toHaveClass(/\b(good|ok|bad)\b/);
  await expect(phone.locator("#conn")).toHaveAttribute("aria-label", /Connection (good|slow|poor), \d+ ms/);
  await expect(phone.locator("#calibrate")).toBeHidden({ timeout: 5000 });
  await host.locator('select[data-setting="grid"]').selectOption("0");
  await hostSees(host, "Fast");
  await host.keyboard.press("Enter"); // steering is only sent from the countdown on

  const steer = () => host.evaluate(() => [...window.__couch.race.cars.values()][0].steer);
  await setPose(phone, 30, -60); // turned right
  await expect.poll(steer).toBeGreaterThan(0.3);
  await setPose(phone, -30, -60); // turned left
  await expect.poll(steer).toBeLessThan(-0.3);
  await setPose(phone, 0, -60); // straight
  await expect.poll(steer).toBe(0);
  expect(app.errors).toEqual([]);
});

test("holding BOOST on the phone is held on the host (that's how you drift)", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const phone = await app.join(code, "Hold");
  await startSensor(phone);
  await hostSees(host, "Hold");
  await host.keyboard.press("Enter");
  await expect(phone.locator("#picker")).toBeHidden();
  const held = () => host.evaluate(() => [...window.__couch.race.cars.values()][0].boostHeld);

  await phone.locator("#boost").dispatchEvent("pointerdown", { pointerId: 1, isPrimary: true });
  await expect.poll(held).toBe(true);
  await phone.locator("#boost").dispatchEvent("pointerup", { pointerId: 1, isPrimary: true });
  await expect.poll(held).toBe(false);
  expect(app.errors).toEqual([]);
});
