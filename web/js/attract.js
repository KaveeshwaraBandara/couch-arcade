// "Attract mode" for the home page: the real game with six bots racing, as a live preview.
// Loaded only after the page has finished loading, paused when it's off screen or the tab is
// hidden, and a single still frame for people who prefer reduced motion.
import { createRenderer } from "./render/renderer.js";
import { createRace, addCar, fillGrid, startCountdown, step, TRACK_LIST } from "./sim/index.js";

export async function startAttract(canvas) {
  const renderer = await createRenderer(canvas);
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let race, trackIndex = 0;

  function newRace() {
    race = createRace(TRACK_LIST[trackIndex++ % TRACK_LIST.length]);
    race.settings.catchUp = "high"; // keeps the pack together, which looks better
    fillGrid(race, addCar, 6, "hard");
    startCountdown(race);
    race.countdown = 0.2; // straight into the action
  }
  newRace();

  // Run only while visible.
  let onScreen = true;
  new IntersectionObserver(([e]) => { onScreen = e.isIntersecting; }).observe(canvas);

  let last = performance.now();
  let acc = 0;
  function frame(now) {
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    if (onScreen && document.visibilityState === "visible") {
      acc += dt;
      const events = [];
      while (acc >= 1 / 60) {
        step(race, 1 / 60);
        events.push(...race.events);
        acc -= 1 / 60;
      }
      renderer.frame(race, dt, events);
      if (race.phase === "results" || race.finishOrder.length >= 3) newRace();
    }
    if (!still) requestAnimationFrame(frame);
  }
  if (still) {
    // One frame, a few seconds into a race, then stop.
    for (let i = 0; i < 60 * 6; i++) step(race, 1 / 60);
    renderer.frame(race, 1 / 60, []);
    renderer.frame(race, 1 / 60, []);
  } else {
    requestAnimationFrame(frame);
  }
}
