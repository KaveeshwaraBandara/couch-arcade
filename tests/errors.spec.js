// When things go wrong, every screen says what happened in plain words (and what to do).
import { test, expect, RELAY, PHONE, hostSees } from "./helpers.js";

const NOWHERE = "ws://localhost:8799"; // nothing listens here: like a relay that's down

test("an unreachable relay: the host, a phone and a remote screen all say so", async ({ app }) => {
  const host = await app.newPage("host", { viewport: { width: 800, height: 450 } });
  await host.goto(`/host.html?relay=${NOWHERE}`);
  const phone = await app.newPage("phone", PHONE);
  await phone.goto(`/play.html?room=ABCD&relay=${NOWHERE}`);
  await phone.locator("#name").fill("Ada");
  await phone.locator("#go").tap();
  const screen = await app.newPage("screen", { viewport: { width: 800, height: 450 } });
  await screen.goto(`/screen.html?room=ABCD&relay=${NOWHERE}`);

  // Each waits a few seconds first, so a quick reconnect doesn't flash a warning.
  await expect(host.locator("#problem")).toContainText("Can't reach the game server", { timeout: 15_000 });
  await expect(host.locator("#problem")).toContainText("Keyboard players still work");
  await expect(phone.locator("#big")).toHaveText("Can't reach the game", { timeout: 15_000 });
  await expect(phone.locator("#sub")).toContainText("Check this phone's internet");
  await expect(screen.locator("#problem")).toContainText("Can't reach the game server", { timeout: 15_000 });
});

test("a full or closed room: the phone explains what to do", async ({ app }) => {
  // A pretend relay that turns every phone away, the way the real one does.
  async function turnedAway(code, reason, closeCode) {
    const phone = await app.newPage(`phone-${code}`, PHONE);
    await phone.routeWebSocket(/\/room\//, (ws) => {
      ws.send(JSON.stringify({ t: "error", code, reason }));
      ws.close({ code: closeCode, reason });
    });
    await phone.goto(`/play.html?room=ABCD&relay=${RELAY}`);
    await phone.locator("#name").fill("Ada");
    await phone.locator("#go").tap();
    return phone;
  }
  const full = await turnedAway("full", "Room is full", 4002);
  await expect(full.locator("#big")).toHaveText("Can't join");
  await expect(full.locator("#sub")).toContainText("already has 8 phones");
  const closed = await turnedAway("closed", "Room closed", 4003);
  await expect(closed.locator("#big")).toHaveText("Room closed");
  await expect(closed.locator("#sub")).toContainText("Ask the host to start a new room");
});

test("a phone that won't share its motion sensors gets buttons, and is told why", async ({ app }) => {
  const { page: host, code } = await app.host();
  const phone = await app.newPage("phone", { ...PHONE, permissions: [] }); // the person said no
  await phone.goto(`/play.html?room=${code}&relay=${RELAY}`);
  await phone.locator("#name").fill("Nope");
  await phone.locator("#go").tap();
  await expect(phone.locator("#sub")).toContainText("Motion access is turned off");
  await hostSees(host, "Nope");
  await host.keyboard.press("Enter");
  await expect(phone.locator("#stick")).toBeVisible(); // steer with the touch stick instead
});

test("the host's screen dropping out mid-game is shown on remote screens", async ({ app }) => {
  const { page: host, code } = await app.host();
  const screen = await app.screen(code);
  await host.locator("#add-keyboard").click();
  await host.locator('select[data-setting="grid"]').selectOption("0");
  await host.locator("#start").click();
  await expect(screen.locator("#lobby")).toBeHidden({ timeout: 10_000 });
  await host.close();
  await expect(screen.locator("#problem")).toContainText("The host's screen dropped out");
});

test("a browser too old to run the game says so instead of showing a blank page", async ({ app }) => {
  const old = await app.newPage("old", { viewport: { width: 800, height: 600 } });
  // Pretend the browser can't understand the page's script.
  await old.route(/\/js\/home\.js/, (route) => route.fulfill({ contentType: "text/javascript", body: "export const broken = ;" }));
  await old.goto("/");
  await expect(old.locator(".old-browser")).toContainText("This browser can't run Couch Arcade");

  const noJs = await app.newPage("no-js", { viewport: { width: 800, height: 600 }, javaScriptEnabled: false });
  await noJs.goto("/play.html?room=ABCD");
  await expect(noJs.locator("noscript .old-browser, .old-browser").first()).toContainText("Couch Arcade needs JavaScript");
});
