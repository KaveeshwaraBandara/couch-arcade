// Graphics quality on the big screen: the button picks high or low, and low draws fewer pixels.
import { test, expect, RELAY } from "./helpers.js";

test("the Graphics button switches to low graphics (fewer pixels), and the choice is remembered", async ({ app }) => {
  const page = await app.newPage("host", { viewport: { width: 800, height: 450 }, deviceScaleFactor: 2 });
  await page.goto(`/host.html?relay=${RELAY}`);
  const button = page.locator("#graphics-toggle");
  await expect(button).toHaveText(/^Graphics: (high|low) \(auto\)$/);
  // Canvas pixels per CSS pixel in the 3D view on this sharp (2x) screen: up to 1.6 in high
  // graphics (more is too slow for most laptops' graphics chips), 0.75 in low.
  const density = () => page.evaluate(() => { const c = document.querySelector("#game"); return c.width / c.clientWidth; });

  await button.click(); // now chosen by hand: the opposite of what it was
  if ((await button.textContent()) === "Graphics: high") await button.click();
  await expect(button).toHaveText("Graphics: low");
  await expect.poll(density).toBeCloseTo(0.75, 1);
  await button.click();
  await expect(button).toHaveText("Graphics: high");
  await expect(button).toHaveAttribute("aria-pressed", "true");
  await expect.poll(density).toBeCloseTo(1.6, 1);

  await page.reload();
  await expect(button).toHaveText("Graphics: high"); // remembered, and no longer automatic
  await expect.poll(density).toBeCloseTo(1.6, 1);
  expect(app.errors).toEqual([]);
});
