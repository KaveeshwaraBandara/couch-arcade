// Scribble Rush: picking it in the host lobby, the drawer choosing a word and drawing on the phone,
// the drawing reaching the big screen and a remote screen, typed guesses (wrong, close, right),
// shout mode, and a game played to the results with its gallery.
import { test, expect, hostSees } from "./helpers.js";

const game = (host) => host.evaluate(() => {
  const g = window.__couch.race;
  const points = g.drawing.ops.reduce((n, op) => n + (op.p ? op.p.length / 2 : 0), 0);
  return { phase: g.phase, drawer: g.drawer && g.players.get(g.drawer).name, word: g.word, ops: g.drawing.ops.length, points, turn: g.turn };
});

// Draws a stroke on the phone's paper through (x, y) points in paper units (1000 × 625).
async function stroke(phone, pts) {
  await phone.evaluate((pts) => {
    const el = document.querySelector("#draw-paper");
    const r = el.getBoundingClientRect();
    const at = ([x, y]) => ({ clientX: r.left + (x / 1000) * r.width, clientY: r.top + (y / 625) * r.height });
    const ev = (type, p) => el.dispatchEvent(new PointerEvent(type, { pointerId: 3, isPrimary: true, bubbles: true, ...at(p) }));
    ev("pointerdown", pts[0]);
    for (const p of pts.slice(1)) ev("pointermove", p);
    ev("pointerup", pts[pts.length - 1]);
  }, pts);
}

async function joinTwo(app, code, host) {
  const ada = await app.join(code, "Ada");
  const bo = await app.join(code, "Bo");
  await hostSees(host, "Ada");
  await hostSees(host, "Bo");
  return { Ada: ada, Bo: bo };
}

// Starts the game and has the drawer pick a word. `word` sets the word behind that card first, for
// checks that need one that can't turn up inside other words on the page (like "ring" in "drawing").
async function startAndPick(host, phones, choice = 0, word = null) {
  for (const p of Object.values(phones)) await p.locator(".ready-btn").tap();
  await expect.poll(async () => (await game(host)).phase, { timeout: 15000 }).toBe("pick");
  const { drawer } = await game(host);
  const draw = phones[drawer];
  const guess = Object.values(phones).find((p) => p !== draw);
  await expect(draw.locator("#big")).toHaveText("Your turn to draw!");
  await expect(guess.locator("#big")).toHaveText(`${drawer} is choosing a word…`);
  await expect(draw.locator(".draw-choice")).toHaveCount(3);
  if (word) await host.evaluate(({ choice, word }) => { window.__couch.race.choices[choice].word = word; }, { choice, word });
  await draw.locator(`[data-choice="${choice}"]`).tap();
  await expect.poll(async () => (await game(host)).phase).toBe("draw");
  return { draw, guess, drawer };
}

test("the drawer draws on the phone, the big screen and a remote screen follow, and guesses score", async ({ app }) => {
  const { page: host, code } = await app.host("&debug");
  const screen = await app.screen(code);
  const phones = await joinTwo(app, code, host);

  await host.locator('[data-game="scribble-rush"]').click();
  await expect(host.locator("#lobby-game-name")).toHaveText("Scribble Rush");
  await expect(host.locator("#start")).toHaveText("Start drawing");
  await expect(host.locator("#add-keyboard")).toBeHidden(); // nobody can draw with arrow keys
  await expect(phones.Ada.locator("body")).toHaveAttribute("data-layout", "draw");
  await expect(screen.locator("body")).toHaveAttribute("data-game", "scribble-rush");

  const { draw, guess, drawer } = await startAndPick(host, phones, 0, "lighthouse");
  const { word } = await game(host);
  expect(word).toBe("lighthouse");
  await expect(draw.locator("#draw-word")).toHaveText(word.split("|")[0]);
  await expect(draw.locator("#draw-paper")).not.toHaveClass(/off/);
  // The guesser sees blanks for the letters, never the word.
  await expect(guess.locator("#big")).toHaveText(`What is ${drawer} drawing?`);
  await expect(guess.locator("#guess-hint .tile").first()).toBeVisible();
  expect(await guess.locator("body").textContent()).not.toContain(word.split("|")[0]);

  // A line, a fill and an undo, all reach the big screen in order.
  await stroke(draw, [[100, 100], [200, 150], [300, 120], [400, 200], [500, 180]]);
  await stroke(draw, [[600, 400], [700, 420]]);
  await expect.poll(async () => (await game(host)).ops).toBe(2);
  await draw.locator("#draw-undo").tap();
  await expect.poll(async () => (await game(host)).ops).toBe(1);
  expect((await game(host)).points).toBe(5);
  // The remote screen gets the hint as blanks (and not the word).
  await expect(screen.locator(".scr-hint .tile").first()).toBeVisible();
  expect(await screen.locator("#hud").textContent()).not.toContain(word.split("|")[0]);

  // A wrong guess goes up on the big screen and is crossed out on the phone.
  await guess.locator("#guess-input").fill("zzzzzz");
  await guess.locator("#guess-send").tap();
  await expect(host.locator(".scr-feed li.guess")).toContainText("zzzzzz");
  await expect(guess.locator("#guess-tries li.wrong")).toHaveText("zzzzzz");
  // The right one: points, and the turn ends because everyone got it.
  await guess.waitForTimeout(800); // one guess every 0.7 s
  await guess.locator("#guess-input").fill(word.split("|")[0].toUpperCase());
  await guess.locator("#guess-input").press("Enter");
  await expect(guess.locator("#big")).toHaveText(/^You got it! \+\d+$/);
  await expect(host.locator(".scr-feed li.right")).toContainText("got it!");
  await expect.poll(async () => (await game(host)).phase, { timeout: 5000 }).toBe("reveal");
  await expect(host.locator(".scr-word")).toHaveText(word.split("|")[0]);
  await expect(draw.locator("#big")).toHaveText(word.split("|")[0]);
  await expect(draw.locator("#sub")).toHaveText(/^1 of 1 got your drawing: \+\d+$/);
  await expect(screen.locator(".scr-word")).toHaveText(word.split("|")[0], { timeout: 5000 });
  expect(app.errors).toEqual([]);
});

test("shout mode: the drawer taps who got it, and a game runs to the results and its gallery", async ({ app }) => {
  const { page: host, code } = await app.host("&debug&game=scribble-rush");
  await host.locator('select[data-setting="rounds"]').selectOption("1");
  await host.locator('select[data-setting="mode"]').selectOption("shout");
  const phones = await joinTwo(app, code, host);

  for (let turn = 0; turn < 2; turn++) {
    const { draw, guess } = turn === 0 ? await startAndPick(host, phones, 2) : await (async () => {
      await expect.poll(async () => (await game(host)).turn, { timeout: 15000 }).toBe(1);
      const { drawer } = await game(host);
      const d = phones[drawer];
      await d.locator('[data-choice="1"]').tap();
      await expect.poll(async () => (await game(host)).phase).toBe("draw");
      return { draw: d, guess: Object.values(phones).find((p) => p !== d) };
    })();
    await expect(guess.locator("#big")).toHaveText("Shout your guess!");
    await expect(guess.locator("#guess-form")).toBeHidden();
    await draw.locator('[data-ink="4"]').tap();
    await stroke(draw, [[300, 300], [500, 200], [700, 300]]);
    await expect.poll(async () => (await game(host)).ops).toBe(1);
    if (turn === 0) {
      await draw.locator(".shout-chip").tap();
      await expect(guess.locator("#big")).toHaveText(/^You got it! \+\d+$/);
    } else {
      await host.evaluate(() => { const g = window.__couch.race; g.timer = g.settings.time - 0.2; });
    }
    await expect.poll(async () => (await game(host)).phase, { timeout: 5000 }).toBe("reveal");
    await host.evaluate(() => { window.__couch.race.timer = 99; }); // skip the rest of the reveal
  }

  await expect(host.locator("#results")).toBeVisible({ timeout: 10000 });
  await expect(host.locator(".scr-gallery figure")).toHaveCount(2);
  await expect(host.locator(".scr-gallery img").first()).toHaveAttribute("src", /^data:image\/png/);
  await expect(host.locator(".results-list li")).toHaveCount(2);
  await expect(phones.Ada.locator("#start-race")).toHaveText("Play again");
  await expect(phones.Ada.locator("#big")).toHaveText(/place$/);
  expect(app.errors).toEqual([]);
});
