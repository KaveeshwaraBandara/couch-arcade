// The race renderer, shared by the host and remote screens. It only draws: it reads a race
// object (live on the host, rebuilt from snapshots on screens) and never changes it.
import { Application, Container } from "pixi.js";
import { createCamera, cameraTarget, stepCamera, carsToFollow } from "./camera.js";
import { TrackView } from "./track-view.js";
import { CarLayer } from "./car-view.js";
import { CountdownOverlay } from "./overlay.js";
import { loadTextures } from "./textures.js";
import { Effects } from "./effects.js";
import { ItemsView } from "./items-view.js";
import { shakeEnabled } from "./settings.js";
import { DEBUG, FpsMeter } from "./debug.js";

// Creates the PixiJS app on an existing <canvas>. Resolves once the GPU is ready.
export async function createRenderer(canvas) {
  const app = new Application();
  await app.init({
    canvas,
    resizeTo: canvas.parentElement,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(2, window.devicePixelRatio || 1),
    background: "#173d29",
    preference: "webgl", // WebGL works on more tablets and TVs than WebGPU today
    autoStart: false, // we render from our own loop, right after the physics steps
  });

  // Wait for the web fonts so name labels don't render in a fallback font.
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
  const tex = await loadTextures();

  const world = new Container(); // in world units, moved and scaled to fit the screen
  const screen = new Container(); // in screen pixels: name labels and other UI that shouldn't scale
  app.stage.addChild(world, screen);

  const groundLayer = new Container(); // grass, road, kerbs, low decorations
  const fxLow = new Container(); // skid marks, smoke
  const itemsLow = new Container(); // item boxes, oil and rockets on the ground
  const carsLow = new Container(); // cars on the ground
  const bridgeLayer = new Container(); // a bridge deck, over the cars underneath it
  const ghostLayer = new Container(); // faint outlines of the cars under the bridge
  const itemsHigh = new Container(); // items on the bridge, shields and magnet beams
  const carsHigh = new Container(); // cars up on the bridge
  const fxHigh = new Container(); // sparks, speed lines
  const canopyLayer = new Container(); // tree tops, drawn over cars
  canopyLayer.alpha = 0.8; // see-through enough that a car under a tree is never lost
  world.addChild(groundLayer, fxLow, itemsLow, carsLow, bridgeLayer, ghostLayer, itemsHigh, carsHigh, fxHigh, canopyLayer);
  const confettiLayer = new Container();
  app.stage.addChild(confettiLayer);

  let trackView = null;
  const cars = new CarLayer({ low: carsLow, high: carsHigh, ghosts: ghostLayer }, screen, tex);
  const countdown = new CountdownOverlay(document.getElementById("countdown"));
  const camera = createCamera();
  const effects = new Effects({ low: fxLow, high: fxHigh, screen: confettiLayer }, tex);
  const itemsView = new ItemsView({ low: itemsLow, high: itemsHigh });
  let trauma = 0; // screen shake amount, 0..1; bumps add to it and it fades away
  let lastPhase = "";
  const fps = DEBUG ? new FpsMeter() : null;

  // Draws one frame. `dt` is real seconds since the last frame; `events` happened since the last frame.
  function frame(race, dt, events = []) {
    fps?.tick(dt);
    if (race.phase !== lastPhase) {
      if (race.phase === "countdown") effects.clear(); // fresh track for a new race
      lastPhase = race.phase;
    }
    if (!trackView || trackView.track !== race.track) {
      trackView?.destroy();
      trackView = new TrackView(race.track, tex);
      groundLayer.addChild(trackView.ground);
      if (trackView.bridge) bridgeLayer.addChild(trackView.bridge);
      ghostLayer.visible = !!trackView.bridge; // ghosts only matter where there's a bridge
      canopyLayer.addChild(trackView.canopy);
      app.renderer.background.color = race.track.theme.background ?? "#173d29";
      effects.clear();
    }

    // Camera: follow the racing cars, or show the whole track in the lobby and results.
    const w = app.screen.width, h = app.screen.height;
    stepCamera(camera, cameraTarget(carsToFollow(race), w, h), dt);
    const view = { scale: camera.zoom, x: w / 2 - camera.x * camera.zoom, y: h / 2 - camera.y * camera.zoom };

    // Screen shake: small and short. The square makes small knocks gentle and big ones punchy.
    for (const ev of events) {
      if (ev.kind === "bump") trauma = Math.min(1, trauma + 0.25 + ev.power * 0.35);
      else if (ev.kind === "rocketBoom") trauma = Math.min(1, trauma + 0.6);
    }
    trauma = Math.max(0, trauma - dt * 2.2);
    if (trauma > 0 && shakeEnabled()) {
      const amp = 10 * trauma * trauma;
      view.x += (Math.random() * 2 - 1) * amp;
      view.y += (Math.random() * 2 - 1) * amp;
    }
    world.scale.set(view.scale);
    world.position.set(view.x, view.y);

    cars.update(race, dt, view, events);
    itemsView.update(race, dt);
    effects.update(race, dt, events, view);
    if (events.some((ev) => ev.kind === "finish" && ev.place === 1)) effects.confettiBurst(w, h);
    countdown.update(race);
    app.render();
  }

  // Low graphics (render/quality.js): fewer pixels and fewer particles.
  function setLow(low) {
    app.renderer.resolution = low ? 1 : Math.min(2, window.devicePixelRatio || 1);
    effects.setLow(low);
  }

  return { app, frame, setLow };
}
