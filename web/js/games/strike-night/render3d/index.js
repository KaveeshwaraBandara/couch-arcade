// Strike Night in 3D: a night-time bowling centre drawn with three.js. Like the 2D view it only
// draws: it reads a game (live on the host, rebuilt from snapshots on remote screens) and never
// changes it.
//
//   const r = await createBowling3D(canvas)
//   r.frame(game, dt, events)    draw one frame; events: what happened since the last one
//   r.setLow(on)                 low graphics: fewer pixels, no shadows or reflections
//   r.destroy()
import * as THREE from "three";
import { Engine } from "../../../render3d/engine.js";
import { DEBUG, FpsMeter } from "../../../render/debug.js";
import { shakeEnabled } from "../../../render/settings.js";
import { COLORS } from "../../../sim/constants.js";
import { Banner } from "../render/banner.js";
import { PlanarReflection } from "./reflection.js";
import { buildAlley } from "./alley.js";
import { AlleyLights } from "./look.js";
import { PinSet } from "./pins.js";
import { BallView } from "./ball.js";
import { Director, CUT_TO_MONITOR } from "./director.js";
import { Scoreboard } from "./scoreboard.js";
import { Pinsetter } from "./machine.js";
import { AimGuide } from "./aim-guide.js";
import { setAniso } from "./textures.js";

export async function createBowling3D(canvas) {
  // The sign and the score monitor are drawn with the page's fonts: wait for them (briefly).
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
  const engine = new Engine(canvas);
  const { scene, renderer } = engine;
  setAniso(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  engine.setBloom(0.28, 0.95);
  const reflection = new PlanarReflection(renderer, { scale: 0.5 });
  const lights = new AlleyLights(engine);
  const alley = buildAlley(reflection);
  scene.add(alley.group);
  const pins = new PinSet(scene);
  const machine = new Pinsetter(scene, pins.geo, pins.mat);
  const ball = new BallView(scene, alley.ballReturn);
  const aim = new AimGuide(scene);
  const director = new Director();
  const scoreboard = new Scoreboard(alley.monitor.screenMat);
  const banner = new Banner(document.getElementById("countdown"));
  const fps = DEBUG ? new FpsMeter() : null;
  if (DEBUG) window.__bowling3d = { scene, get camera() { return director.camera; } };
  let low = false;
  let lastPhase = null, lastRack = null, lastPins = null;
  const glowBase = alley.glowMats.map((m) => (m.emissiveIntensity ?? 1));
  const glowColor = alley.glowMats.map((m) => m.color?.clone());

  // The pinsetter starts its work whenever the game clears the deck.
  function watchRack(game) {
    const cleared = lastPins && (game.rack !== lastRack || game.pins.some((p, i) => p.state === "gone" && lastPins[i].state === "down"));
    if (cleared && lastPhase !== null) machine.start(game.rack !== lastRack ? "fresh" : "sweep", lastPins, game.pins);
    if (game.phase === "rolling" && machine.busy) machine.finish();
    lastRack = game.rack;
    lastPins = game.pins.map((p) => ({ ...p, q: [...p.q] }));
  }

  function react(game, events) {
    for (const ev of events) {
      if (ev.kind === "impact") director.shake(0.25 + ev.power * 0.5);
      else if (ev.kind === "result") {
        const bowler = game.players?.get(ev.pid);
        const color = COLORS[(bowler?.color ?? 0) % COLORS.length];
        if (ev.mark === "X") {
          lights.burst(color, 1);
          scoreboard.celebrate("STRIKE!", color, CUT_TO_MONITOR);
          director.shake(0.35);
        } else if (ev.mark === "/") {
          lights.burst("#ffffff", 0.6);
          scoreboard.celebrate("SPARE!", color, CUT_TO_MONITOR);
        }
      }
    }
  }

  function frame(game, dt, events = []) {
    fps?.tick(dt);
    watchRack(game);
    react(game, events);
    lastPhase = game.phase;
    machine.update(dt);
    pins.update(game.pins, { lift: machine.busy ? machine.lift : null, hidden: machine.busy ? machine.hidden : null });
    ball.update(game);
    aim.update(game, dt);
    lights.update(dt);
    // Strike lights: the neon strips and the sign flare up, then settle.
    alley.glowMats.forEach((m, i) => {
      if (m.emissiveIntensity !== undefined && m.emissiveMap) m.emissiveIntensity = glowBase[i] * (1 + lights.flash * 1.5);
      else if (glowColor[i]) m.color.copy(glowColor[i]).multiplyScalar(1 + lights.flash * 2);
    });
    scoreboard.update(game, dt);
    director.update(game, dt, shakeEnabled());
    banner.update(game);
    const cam = director.camera;
    engine.resize();
    cam.aspect = engine.width / engine.height;
    cam.updateProjectionMatrix();
    reflection.update(scene, cam);
    engine.render([{ camera: cam, x: 0, y: 0, w: engine.width, h: engine.height }]);
  }

  function setLow(on) {
    low = on;
    engine.setQuality(on ? "low" : "high");
    reflection.setEnabled(!on);
  }

  return {
    frame,
    setLow,
    get low() { return low; },
    destroy() {
      banner.clear();
      reflection.dispose();
      scoreboard.dispose();
      pins.dispose();
      ball.dispose();
      engine.dispose();
    },
    debug: { scene, director, engine },
  };
}
