// Saucer Sumo in 3D: a floating arena high above the clouds at dusk, drawn with three.js. Like the
// 2D view it only draws: it reads a game (live on the host, rebuilt from snapshots on remote
// screens) and never changes it.
//
//   const r = await createSumo3D(canvas)
//   r.frame(game, dt, events)    draw one frame; events: what happened since the last one
//   r.setLow(on)                 low graphics: fewer pixels, no shadows or glow, fewer sparks
//   r.destroy()
import * as THREE from "three";
import { Engine } from "../../../render3d/engine.js";
import { setMaxAnisotropy } from "../../../render3d/util.js";
import { DEBUG, FpsMeter } from "../../../render/debug.js";
import { shakeEnabled } from "../../../render/settings.js";
import { COLORS } from "../../../sim/constants.js";
import { TILES } from "../sim/arena.js";
import { Banner } from "../render/banner.js";
import { SumoLook } from "./look.js";
import { ArenaView } from "./arena.js";
import { SaucerFleet } from "./saucers.js";
import { SumoEffects } from "./fx.js";
import { SumoDirector } from "./director.js";

export async function createSumo3D(canvas) {
  // The name tags and "KO!" words are drawn with the page's fonts: wait for them (briefly).
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
  const engine = new Engine(canvas);
  const { scene, renderer } = engine;
  setMaxAnisotropy(Math.min(8, renderer.capabilities.getMaxAnisotropy()));
  engine.setBloom(0.5, 0.88);
  const look = new SumoLook(engine);
  const arena = new ArenaView(scene);
  const fleet = new SaucerFleet(scene);
  const fx = new SumoEffects(scene);
  const director = new SumoDirector();
  const banner = new Banner(document.getElementById("countdown"));
  const fps = DEBUG ? new FpsMeter() : null;
  if (DEBUG) window.__sumo3d = { scene, director, fleet, arena };
  let low = false;
  const fellAt = new Map(); // pid → where it went over the edge, for the "KO!" tag

  const colorOf = (game, pid) => new THREE.Color(COLORS[(game.players?.get(pid)?.color ?? 0) % COLORS.length]);
  const nameOf = (game, pid) => game.players?.get(pid)?.name ?? "";

  function react(game, events) {
    for (const ev of events) {
      if (ev.kind === "bump") {
        fx.bump(ev);
        fleet.get(ev.a)?.hit(ev.power);
        fleet.get(ev.b)?.hit(ev.power);
        if (ev.power > 0.25) director.shake(ev.power * 0.7);
      } else if (ev.kind === "dash") {
        const s = game.saucers.find((x) => x.pid === ev.pid);
        if (s) fx.dash(s.x - Math.cos(s.face) * 0.6, s.z - Math.sin(s.face) * 0.6, colorOf(game, ev.pid));
      } else if (ev.kind === "drop") {
        const t = TILES[ev.tile];
        if (t) fx.crumble(t.x, t.z);
      } else if (ev.kind === "fall") {
        const s = game.saucers.find((x) => x.pid === ev.pid);
        if (s) fellAt.set(ev.pid, { x: s.x, z: s.z });
      } else if (ev.kind === "out") {
        const at = fellAt.get(ev.pid);
        const s = game.saucers.find((x) => x.pid === ev.pid);
        if (s) fx.splash(s.x, s.z, colorOf(game, ev.pid));
        if (at) {
          // Pull the tag in a little from the edge so it's never off screen.
          const k = Math.min(1, 7.5 / (Math.hypot(at.x, at.z) || 1));
          if (ev.by) fx.popup(at.x * k, at.z * k, "KO!", nameOf(game, ev.by), COLORS[(game.players?.get(ev.by)?.color ?? 0) % COLORS.length]);
          else fx.popup(at.x * k, at.z * k, "OUT", nameOf(game, ev.pid), "#c9c3e6");
        }
        fellAt.delete(ev.pid);
      } else if (ev.kind === "roundOver" && ev.pid) {
        const s = game.saucers.find((x) => x.pid === ev.pid);
        if (s) fx.ring(s.x, 0.4, s.z, 6, colorOf(game, ev.pid).multiplyScalar(1.5), 0.8);
      }
    }
  }

  function frame(game, dt, events = []) {
    fps?.tick(dt);
    react(game, events);
    look.update(dt, low);
    arena.update(game, dt);
    fleet.update(game, dt);
    fx.update(dt);
    banner.update(game);
    engine.resize();
    const aspect = engine.width / engine.height;
    director.update(game, dt, aspect, shakeEnabled());
    engine.render([{ camera: director.camera, x: 0, y: 0, w: engine.width, h: engine.height }]);
  }

  function setLow(on) {
    low = on;
    engine.setQuality(on ? "low" : "high");
    fx.setLow(on);
  }

  return {
    frame,
    setLow,
    get low() { return low; },
    destroy() {
      banner.clear();
      fleet.dispose();
      fx.dispose();
      engine.dispose();
    },
    debug: { scene, director, engine },
  };
}
