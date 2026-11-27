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

function expectBigAndNamed(list) {
  expect(list.length).toBeGreaterThan(0);
  for (const c of list) {
    expect.soft(c.w, `${c.what} width`).toBeGreaterThanOrEqual(MIN);
    expect.soft(c.h, `${c.what} height`).toBeGreaterThanOrEqual(MIN);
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

  // Buttons mode: ◀ ▶ and BOOST in one column, all reachable with one thumb.
  await phone.locator('input[name="mode"][value="buttons"]').check();
  await phone.locator("#close-settings").tap();
  expectBigAndNamed(await controls(phone, "#live"));
  const boost = await phone.locator("#boost").boundingBox();
  const left = await phone.locator("#left").boundingBox();
  const right = await phone.locator("#right").boundingBox();
  const span = Math.max(boost.x + boost.width, right.x + right.width) - Math.min(boost.x, left.x);
  expect(span, "one-handed: the controls share one column").toBeLessThan(844 * 0.6);

  // Keyboard users can see where they are.
  await phone.keyboard.press("Tab");
  const outline = await phone.evaluate(() => getComputedStyle(document.activeElement).outlineStyle);
  expect(outline).not.toBe("none");
  expect(app.errors).toEqual([]);
});
