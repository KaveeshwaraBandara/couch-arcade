// Lagoon Links in 3D: nine holes of mini golf on a tropical island, drawn with three.js. Like the 2D
// view it only draws: it reads a game (live on the host, rebuilt from snapshots on remote screens)
// and never changes it.
//
//   const r = await createLinks3D(canvas)
//   r.frame(game, dt, events)    draw one frame; events: what happened since the last one
//   r.setLow(on)                 low graphics: fewer pixels, no shadows or glow, fewer particles
//   r.destroy()
import * as THREE from "three";
import { Engine } from "../../../render3d/engine.js";
import { DEBUG, FpsMeter } from "../../../render/debug.js";
import { COLORS } from "../../../sim/constants.js";
import { holeAt, scoreName } from "../sim/game.js";
import { Banner } from "../render/banner.js";
import { LinksLook } from "./look.js";
import { Island } from "./island.js";
import { HoleViews } from "./holes3d.js";
import { PartViews } from "./parts3d.js";
import { BallViews } from "./balls3d.js";
import { LinksEffects } from "./fx3d.js";
import { LinksDirector } from "./director.js";
import { holeOffset, POOL_Y } from "./layout.js";

export async function createLinks3D(canvas) {
  // The tags, signs and score words are drawn with the page's fonts: wait for them (briefly).
  await Promise.race([document.fonts?.ready, new Promise((r) => setTimeout(r, 1500))]);
  const engine = new Engine(canvas);
  const { scene } = engine;
  engine.setBloom(0.22, 0.92);
  const look = new LinksLook(engine);
  const island = new Island(scene);
  const holes = new HoleViews(scene);
  const parts = new PartViews(scene);
  const balls = new BallViews(scene);
  const fx = new LinksEffects(scene);
  const director = new LinksDirector();
  const banner = new Banner(document.getElementById("countdown"));
  const fps = DEBUG ? new FpsMeter() : null;
  if (DEBUG) window.__links3d = { scene, director, balls, engine };
  let low = false;
  let measured = -1;

  const colorOf = (game, pid) => new THREE.Color(COLORS[(game.players?.get(pid)?.color ?? 0) % COLORS.length]);
  const cssColor = (game, pid) => COLORS[(game.players?.get(pid)?.color ?? 0) % COLORS.length];

  function react(game, events, n, hole) {
    if (!hole) return;
    const o = holeOffset(n);
    const cupX = o.x + hole.cup.x, cupZ = o.z + hole.cup.z;
    for (const ev of events) {
      const at = ev.pid ? balls.where(ev.pid) : null;
      if (ev.kind === "putt" && at) fx.strike(at.x, at.y - 0.1, at.z, ev.power ?? 0.5);
      else if (ev.kind === "bumper") parts.hit(n, ev.part, ev.power ?? 0.5);
      else if (ev.kind === "water" && at) {
        if (ev.splash) fx.splash(at.x, POOL_Y, at.z);
      } else if (ev.kind === "cup") fx.holed(cupX, hole.cupY, cupZ, colorOf(game, ev.pid));
      else if (ev.kind === "holed") {
        const name = game.players?.get(ev.pid)?.name ?? "";
        const under = ev.strokes - ev.par;
        fx.popup(cupX, hole.cupY + 0.3, cupZ, scoreName(ev.strokes, ev.par), name, under <= -1 ? "#f6c945" : cssColor(game, ev.pid));
        if (under <= -1) fx.celebrate(cupX, hole.cupY, cupZ, ev.strokes === 1 ? 2 : 1);
      } else if (ev.kind === "pickup" && at) {
        fx.popup(at.x, at.y, at.z, "Picked up", game.players?.get(ev.pid)?.name ?? "", "#d7e3ea");
      }
    }
  }

  // How much of the screen's left side the scoreboard covers, checked now and then (reading the
  // page's layout every frame would slow it down).
  function measureHud(game, dt) {
    measured -= dt;
    if (measured > 0) return;
    measured = 0.5;
    const hud = document.getElementById("hud");
    let reserve = 0;
    if (hud && !hud.classList.contains("hidden") && (game.phase === "play" || game.phase === "intro")) {
      const box = hud.getBoundingClientRect(), page = canvas.getBoundingClientRect();
      if (page.width > 0 && box.width > 0 && box.height > page.height * 0.3) reserve = Math.max(0, Math.min(0.4, (box.right - page.left + 8) / page.width));
    }
    director.reserve = Math.round(reserve * 50) / 50;
  }

  function frame(game, dt, events = []) {
    fps?.tick(dt);
    const inHole = game.phase === "intro" || game.phase === "play" || game.phase === "scorecard";
    const n = inHole ? game.holes?.[game.index] ?? -1 : -1;
    const hole = n >= 0 ? holeAt(n) : null;
    const o = n >= 0 ? holeOffset(n) : { x: 0, z: 0 };
    measureHud(game, dt);
    look.update(dt);
    island.update(dt);
    holes.update(dt);
    parts.update(dt, n, game.holeTime ?? 0);
    balls.update(game, dt, hole, o);
    react(game, events, n, hole);
    fx.update(dt);
    banner.update(game, events, dt);
    engine.resize();
    director.update(game, dt, engine.width / engine.height, n, hole);
    const f = director.focus();
    look.fitShadow(f.x, f.z, f.r);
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
      balls.dispose();
      fx.dispose();
      engine.dispose();
    },
    debug: { scene, director, engine },
  };
}
