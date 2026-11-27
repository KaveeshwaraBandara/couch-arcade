// Shared helpers for the Playwright tests: open a host, join phones, collect console errors.
import { expect } from "@playwright/test";

export const RELAY = "ws://localhost:8787";

// A landscape phone with a touch screen.
export const PHONE = {
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
};

// Remembers every console error and uncaught exception on a page, so a test can assert there were none.
export function watchErrors(page, errors, label) {
  page.on("console", (m) => { if (m.type() === "error") errors.push(`[${label}] ${m.text()}`); });
  page.on("pageerror", (e) => errors.push(`[${label}] ${e.message}`));
}

// Tests shouldn't depend on Google Fonts being reachable: answer font requests with empty CSS.
async function offlineFonts(context) {
  await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
    route.fulfill({ status: 200, contentType: "text/css", body: "" }));
}

export async function openHost(browser, errors, query = "") {
  const context = await browser.newContext({ viewport: { width: 1280, height: 720 } });
  await offlineFonts(context);
  const page = await context.newPage();
  watchErrors(page, errors, "host");
  await page.goto(`/host.html?relay=${RELAY}${query}`);
  const code = (await page.locator("#room-code").textContent()).trim();
  expect(code).toMatch(/^[A-Z0-9]{4}$/);
  return { page, code };
}

export async function openPhone(browser, code, errors, label = "phone") {
  const context = await browser.newContext(PHONE);
  await offlineFonts(context);
  const page = await context.newPage();
  watchErrors(page, errors, label);
  await page.goto(`/play.html?room=${code}&relay=${RELAY}`);
  return page;
}

// Opens play.html, types a name and taps Start.
export async function joinPhone(browser, code, name, errors) {
  const page = await openPhone(browser, code, errors, name);
  await page.locator("#name").fill(name);
  await page.locator("#go").tap();
  await expect(page.locator("#live")).toBeVisible();
  return page;
}

// Fires a fake motion-sensor reading, like a phone tilted to the side.
export async function tilt(page, beta, gamma) {
  await page.evaluate(([b, g]) => {
    window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: b, gamma: g }));
  }, [beta, gamma]);
}
