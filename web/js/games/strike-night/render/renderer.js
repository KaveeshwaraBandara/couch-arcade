// Strike Night's renderer, shared by the host and remote screens. It only draws: it reads a game
// (live on the host, rebuilt from snapshots on screens) and never changes it.
import { Application, Container } from "pixi.js";
import { shakeEnabled } from "../../../render/settings.js";
import { DEBUG, FpsMeter } from "../../../render/debug.js";
import { createCamera, stepCamera, projector } from "./camera.js";
import { LaneView } from "./lane-view.js";
import { RackView } from "./rack-view.js";
import { BowlingEffects } from "./effects.js";
import { Banner } from "./banner.js";
import { makeTextures } from "./textures.js";

// Creates the PixiJS app on an existing <canvas>. Resolves once the GPU is ready.
export async function createBowlingRenderer(canvas) {
  const app = new Application();
  await app.init({
    canvas,
    resizeTo: canvas.parentElement,
    antialias: true,
    autoDensity: true,
    resolution: Math.min(2, window.devicePixelRatio || 1),
    background: "#0c0a22",
    preference: "webgl", // WebGL works on more tablets and TVs than WebGPU today
    autoStart: false, // we render from our own loop, right after the physics steps
  });
  // Wait for the web fonts so the neon sign doesn't render in a fallback font.
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);

  const tex = makeTextures();
  const world = new Container(); // everything on the lane; shaken as a whole
  const shadows = new Container();
  const things = new Container(); // pins and ball, nearest drawn last
  const fx = new Container();
  const lane = new LaneView();
  world.addChild(lane.root, shadows, things, fx);
  const overlay = new Container(); // confetti, in screen pixels
  app.stage.addChild(world, overlay);

  const rack = new RackView({ shadows, things }, tex);
  const effects = new BowlingEffects({ world: fx, screen: overlay }, tex);
  const banner = new Banner(document.getElementById("countdown"));
  const cam = createCamera();
  const fps = DEBUG ? new FpsMeter() : null;

  // Draws one frame. `dt` is real seconds since the last frame; `events` happened since the last frame.
  function frame(game, dt, events = []) {
    fps?.tick(dt);
    const w = app.screen.width, h = app.screen.height;
    stepCamera(cam, game, dt);
    const project = projector(cam, w, h);
    lane.draw(project, cam, game, w, h);
    rack.update(game, project, dt);
    const [dx, dy] = effects.update(game, events, project, dt, w, h, shakeEnabled());
    world.position.set(dx, dy);
    banner.update(game);
    app.render();
  }

  // Low graphics (render/quality.js): fewer pixels, fewer particles, no neon glow.
  function setLow(low) {
    app.renderer.resolution = low ? 1 : Math.min(2, window.devicePixelRatio || 1);
    effects.setLow(low);
    lane.low = low;
  }

  function destroy() {
    banner.clear();
    app.destroy(true, { children: true });
  }

  return { app, frame, setLow, destroy };
}
