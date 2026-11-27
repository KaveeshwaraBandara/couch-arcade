// The race renderer, shared by the host and remote screens. It only draws: it reads a race
// object (live on the host, rebuilt from snapshots on screens) and never changes it.
import { Application, Container } from "pixi.js";
import { WORLD_W, WORLD_H } from "../sim/index.js";
import { TrackView } from "./track-view.js";
import { CarLayer } from "./car-view.js";
import { CountdownOverlay } from "./overlay.js";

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

  const world = new Container(); // in world units, moved and scaled to fit the screen
  const screen = new Container(); // in screen pixels: name labels and other UI that shouldn't scale
  app.stage.addChild(world, screen);

  const trackLayer = new Container();
  const carLayer = new Container();
  world.addChild(trackLayer, carLayer);

  let trackView = null;
  const cars = new CarLayer(carLayer, screen);
  const countdown = new CountdownOverlay(document.getElementById("countdown"));

  // Draws one frame. `dt` is real seconds since the last frame.
  function frame(race, dt) {
    if (!trackView || trackView.track !== race.track) {
      trackView?.destroy();
      trackView = new TrackView(race.track);
      trackLayer.addChild(trackView.container);
    }

    // Fit the whole world on screen, centered.
    const w = app.screen.width, h = app.screen.height;
    const scale = Math.min(w / WORLD_W, h / WORLD_H);
    const view = { scale, x: (w - WORLD_W * scale) / 2, y: (h - WORLD_H * scale) / 2 };
    world.scale.set(view.scale);
    world.position.set(view.x, view.y);

    cars.update(race, dt, view);
    countdown.update(race);
    app.render();
  }

  return { app, frame };
}
