// English and Sinhala on the home page and the phone controller.
import { test, expect } from "./helpers.js";

test("the home page switches to Sinhala and remembers it", async ({ app }) => {
  const page = await app.newPage("home", { viewport: { width: 1280, height: 800 } });
  await page.goto("/");
  await expect(page.locator("h1")).toContainText("Every phone is a controller");
  await page.locator("#lang").selectOption("si");
  await expect(page.locator("html")).toHaveAttribute("lang", "si");
  await expect(page.locator("h1")).toContainText("පාලකයයි");
  await expect(page.locator(".steps li").first()).toContainText("Start a room"); // the big screen's button keeps its name
  await page.reload();
  await expect(page.locator("h1")).toContainText("පාලකයයි");
  expect(app.errors).toEqual([]);
});

test("the phone controller speaks Sinhala, including messages from the game", async ({ app }) => {
  const { code } = await app.host();
  const phone = await app.phone(code, "Si");
  await phone.locator("#lang").selectOption("si");
  await expect(phone.locator("#go")).toHaveText("අරඹන්න");
  await phone.locator("#name").fill("Nimal");
  await phone.locator("#go").tap();
  await expect(phone.locator("#big")).toHaveText("ඔබේ කාර් එක තෝරන්න");
  await expect(phone.locator('.swatch[data-color="0"]')).toHaveAttribute("aria-label", /රතු/);
  // Switching back to English redraws what's on screen.
  await phone.locator("#open-settings").tap();
  await phone.locator("#lang-settings").selectOption("en");
  await phone.locator("#close-settings").tap();
  await expect(phone.locator("#big")).toHaveText("Pick your car");
  expect(app.errors).toEqual([]);
});
