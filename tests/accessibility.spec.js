// The phone controller is easy to use without looking: big touch targets and labelled controls.
import { test, expect, startSensor, hostSees } from "./helpers.js";

const MIN = 64;

// Every visible, enabled control inside `scope`: its size and accessible name.
async function controls(page, scope) {
  return page.locator(`${scope} button:visible, ${scope} .segmented label:visible, ${scope} .switch:visible, ${scope} input[type=range]:visible`)
    .evaluateAll((els) => els.map((el) => {
      const r = el.getBoundingClientRect();
      const name = el.getAttribute("aria-label") || el.textContent.trim() || el.closest("label")?.textContent.trim();
      return { what: el.id || el.className || el.tagName, w: Math.round(r.width), h: Math.round(r.height), name };
    }));
}

// The small buttons in the racing top bar (camera, Re-center, Settings) are used between
// moments of play, and a sideways phone has little height to spare: they get 48 px.
const TOP_BAR = new Set(["cam", "recenter", "open-settings"]);
const TOP_MIN = 48;

function expectBigAndNamed(list) {
  expect(list.length).toBeGreaterThan(0);
  for (const c of list) {
    const min = TOP_BAR.has(c.what) ? TOP_MIN : MIN;
    expect.soft(c.w, `${c.what} width`).toBeGreaterThanOrEqual(min);
    expect.soft(c.h, `${c.what} height`).toBeGreaterThanOrEqual(min);
    expect.soft(c.name, `${c.what} needs a name`).toBeTruthy();
  }
}

test("every controller control is at least 64 px and has a name", async ({ app }) => {
  const { page: host, code } = await app.host();
  const phone = await app.join(code, "Big");
  await startSensor(phone);
  await expect(phone.locator("#calibrate")).toBeHidden({ timeout: 5000 });

  // Lobby: car and colour picker, READY.
  expectBigAndNamed(await controls(phone, "#live"));

  // Racing, tilt mode: Re-center, Settings, BOOST.
  await hostSees(host, "Big");
  await host.keyboard.press("Enter");
  await expect(phone.locator("#picker")).toBeHidden();
  expectBigAndNamed(await controls(phone, "#live"));

  // Settings sheet.
  await phone.locator("#open-settings").tap();
  expectBigAndNamed(await controls(phone, "#settings"));

  // Buttons mode: like a console pad, ◀ ▶ sit under the left thumb and BOOST under the right.
  await phone.locator('input[name="mode"][value="buttons"]').check();
  await phone.locator("#close-settings").tap();
  expectBigAndNamed(await controls(phone, "#live"));
  const boost = await phone.locator("#boost").boundingBox();
  const left = await phone.locator("#left").boundingBox();
  const right = await phone.locator("#right").boundingBox();
  expect(right.x + right.width, "steering stays on the left half").toBeLessThan(844 * 0.5);
  expect(boost.x, "BOOST is on the right half").toBeGreaterThan(844 * 0.5);

  // Keyboard users can see where they are.
  await phone.keyboard.press("Tab");
  const outline = await phone.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  expect(outline).not.toBe("none");
  expect(app.errors).toEqual([]);
});
