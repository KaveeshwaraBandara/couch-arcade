// Shared helpers for the Playwright tests. Tests get an `app` fixture that opens hosts, phones
// and remote screens, collects console errors, and closes everything when the test ends
// (otherwise pages from earlier tests keep rendering in the background and slow later ones).
import { test as base, expect } from "@playwright/test";

export { expect };

export const RELAY = "ws://localhost:8788"; // the test relay started by playwright.config.js

// A landscape phone with a touch screen whose motion sensors the person has allowed.
export const PHONE = {
  viewport: { width: 844, height: 390 },
  hasTouch: true,
  isMobile: true,
  deviceScaleFactor: 2,
  permissions: ["accelerometer", "gyroscope", "magnetometer"],
};

export const test = base.extend({
  app: async ({ browser }, use, testInfo) => {
    const contexts = [];
    const errors = [];
    const logs = []; // every console line from every page, printed if the test fails

    async function newPage(label, options) {
      const context = await browser.newContext(options);
      contexts.push(context);
      // Tests shouldn't depend on Google Fonts being reachable: answer with empty CSS.
      await context.route(/fonts\.(googleapis|gstatic)\.com/, (route) =>
        route.fulfill({ status: 200, contentType: "text/css", body: "" }));
      const page = await context.newPage();
      page.on("console", (m) => {
        logs.push(`${new Date().toISOString().slice(11, 23)} [${label}] ${m.type()}: ${m.text()}`);
        if (m.type() === "error") errors.push(`[${label}] ${m.text()}`);
      });
      page.on("pageerror", (e) => {
        logs.push(`[${label}] pageerror: ${e.message}`);
        errors.push(`[${label}] ${e.message}`);
      });
      return page;
    }

    const app = {
      errors,
      newPage,

      // Opens host.html and returns the page and its room code.
      // The race uses the classic 2D view unless a test asks for 3D ({ view: "3d" }): the tests
      // run WebGL in software, where the 3D world is too slow to race in real time.
      async host(query = "", { view = "2d" } = {}) {
        // Small viewport: fewer pixels keep them quick.
        const page = await newPage("host", { viewport: { width: 800, height: 450 } });
        await page.addInitScript((v) => {
          try {
            const s = JSON.parse(localStorage.getItem("ca-race-settings") || "{}");
            localStorage.setItem("ca-race-settings", JSON.stringify({ ...s, view: v }));
          } catch {}
        }, view);
        await page.goto(`/host.html?relay=${RELAY}${query}`);
        const code = (await page.locator("#room-code").textContent()).trim();
        expect(code).toMatch(/^[A-Z0-9]{4}$/);
        return { page, code };
      },

      // Opens play.html for a room, without joining yet. `init` runs in the page before its own
      // scripts (for example to fake a phone without vibration).
      async phone(code, label = "phone", { query = "", init } = {}) {
        const page = await newPage(label, PHONE);
        if (init) await page.addInitScript(init);
        await page.goto(`/play.html?room=${code}&relay=${RELAY}${query}`);
        return page;
      },

      // Opens play.html, types a name and taps Start.
      async join(code, name, options) {
        const page = await app.phone(code, name, options);
        await page.locator("#name").fill(name);
        await page.locator("#go").tap();
        await expect(page.locator("#live")).toBeVisible();
        return page;
      },

      async screen(code) {
        const page = await newPage("screen", { viewport: { width: 800, height: 450 } });
        await page.goto(`/screen.html?room=${code}&relay=${RELAY}`);
        return page;
      },
    };

    await use(app);
    if (testInfo.status !== testInfo.expectedStatus) {
      await testInfo.attach("browser-console", { body: logs.join("\n") || "(no console output)", contentType: "text/plain" });
      console.log(`--- browser console for "${testInfo.title}" ---\n${logs.join("\n")}`);
    }
    await Promise.all(contexts.map((c) => c.close()));
  },
});

// Waits until the host lists a player. A phone shows it has joined a moment before the host
// hears about it; a race started in between would begin without that player (who then joins
// mid-race, behind the bots).
export async function hostSees(host, name) {
  await expect(host.locator("#players li", { hasText: name })).toBeVisible();
}

// Fires a fake motion-sensor reading. The test phones are landscape (screen angle 90°): there,
// gamma around -60 is "held up, tipped back a bit", and beta is how far it's turned like a wheel.
export async function tilt(page, beta, gamma) {
  await page.evaluate(([b, g]) => {
    window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: b, gamma: g }));
  }, [beta, gamma]);
}

// Makes the page behave like a phone with a working motion sensor: it keeps sending readings
// (30 a second), held level in landscape. Change the pose later with tilt() or setPose().
export async function startSensor(page, beta = 0, gamma = -60) {
  await page.evaluate(([b, g]) => {
    window.__pose = [b, g];
    clearInterval(window.__sensor);
    window.__sensor = setInterval(() => {
      const [pb, pg] = window.__pose;
      window.dispatchEvent(new DeviceOrientationEvent("deviceorientation", { alpha: 0, beta: pb, gamma: pg }));
    }, 33);
  }, [beta, gamma]);
}

export async function setPose(page, beta, gamma) {
  await page.evaluate(([b, g]) => { window.__pose = [b, g]; }, [beta, gamma]);
}
