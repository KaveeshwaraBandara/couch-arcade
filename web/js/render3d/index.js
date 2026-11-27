// The realistic 3D view of Tilt Racers, used by the host and remote screens instead of the 2D
// one (render/renderer.js) when 3D is on. Like the 2D renderer it only draws: it reads a race
// (live on the host, rebuilt from snapshots on remote screens) and never changes it.
//
//   const r = await createRenderer3D(canvas)
//   r.frame(race, dt, events, alpha)   draw; alpha (0..1) blends from each car's previous physics step
//   r.setLow(on)                       low graphics: fewer pixels, no shadows, simple cars
//   r.setLook({ time, rain })          "sunset" | "day" | "night", rain on/off (null = the track's own)
//   r.cycleCamera(pid)                 that player's camera: chase → far → hood
//   r.setSplit(on)                     split screen for up to 4 players, or one camera for all
//   r.destroy()
import * as THREE from "three";
import { Engine } from "./engine.js";
import { Look } from "./look.js";
import { TrackGeo } from "./track-geo.js";
import { buildRoad } from "./road.js";
import { buildScenery } from "./scenery.js";
import { CarLayer } from "./cars.js";
import { Effects } from "./fx.js";
import { Items3D } from "./items3d.js";
import { Director } from "./director.js";
import { Hud3D } from "./hud3d.js";
import { loadCarModel, loadSky, loadWaterNormals } from "./assets.js";
import { toX, toZ, lerp, angleLerp } from "./util.js";
import { CountdownOverlay } from "../render/overlay.js";
import { DEBUG, FpsMeter } from "../render/debug.js";

// Each track's own time of day, unless the host picks one.
const TRACK_LOOK = { speedway: { time: "sunset" }, twisty: { time: "day" }, figure8: { time: "night" } };

export async function createRenderer3D(canvas) {
  const engine = new Engine(canvas);
  const { scene } = engine;
  const look = new Look(engine);
  const cars = new CarLayer(scene, look);
  const fx = new Effects(scene);
  const hud = new Hud3D(canvas.parentElement ?? document.body);
  const countdown = new CountdownOverlay(document.getElementById("countdown"));
  const fps = DEBUG ? new FpsMeter() : null;
  let world = null; // { track, geo, road, scenery, items, director }
  let chosenLook = { time: null, rain: null };
  let split = true;
  let low = false;
  let time = 0;
  let lastPhase = "";
  const guesses = new Map(); // pid -> last nearest track point, for finding a car's road height fast
  const sunAt = new THREE.Vector3();

  function buildWorld(track) {
    if (world) {
      for (const g of [world.road.group, world.scenery.group]) {
        g.removeFromParent();
        g.traverse((o) => o.geometry?.dispose());
      }
      world.items.dispose();
    }
    const geo = new TrackGeo(track);
    const road = buildRoad(geo, track.theme);
    const scenery = buildScenery(geo, { seed: [...track.id].reduce((a, ch) => a + ch.charCodeAt(0), 0) });
    scene.add(road.group, scenery.group);
    const items = new Items3D(scene, geo);
    const director = new Director(geo);
    director.split = split;
    const old = world?.director;
    if (old) director.modes = old.modes;
    world = { track, geo, road, scenery, items, director };
    guesses.clear();
    fx.clear();
    if (water) scenery.addWater(water, look.sunDir);
    applyLook();
  }

  function applyLook() {
    const base = TRACK_LOOK[world?.track.id] ?? { time: "sunset" };
    look.set({ time: chosenLook.time ?? base.time, rain: chosenLook.rain ?? false });
  }
  look.onChange.push((l) => {
    if (!world) return;
    const night = l.night;
    const s = world.scenery;
    s.buildingMats.forEach((m) => (m.emissiveIntensity = night ? 1.4 : 0.05));
    s.lampHeadMat.color.set(night ? 0xffe2b8 : 0x9a9a95).multiplyScalar(night ? 3 : 1);
    s.poolMat.opacity = night ? 0.6 : 0; // softer, so the road under a lamp doesn't wash out
    world.road.setWet(l.rain);
    if (s.water) {
      const u = s.water.material.uniforms;
      u.sunColor.value.set(night ? 0x223344 : 0xffc890);
      u.waterColor.value.set(night ? 0x020812 : l.rain ? 0x1a2a30 : 0x0d3a4a);
      u.sunDirection.value.copy(l.sunDir).normalize();
    }
  });

  // Heavier files arrive in the background; each one upgrades the picture when it lands.
  let water = null;
  loadCarModel().then((m) => cars.setModel(m)).catch((e) => console.warn("Car model didn't load; using the simple car.", e));
  for (const name of ["sunset", "night"]) loadSky(name).then((t) => look.setSkyPhoto(name, t)).catch((e) => console.warn("Sky photo didn't load.", e));
  loadWaterNormals().then((t) => {
    water = t;
    if (world && !low) world.scenery.addWater(t, look.sunDir);
    applyLook();
  }).catch(() => {});

  // Where each car is drawn this frame: between its last two physics steps (smooth on any screen
  // refresh rate), at the height of the road under it.
  function poses(race, alpha) {
    const out = new Map();
    for (const car of race.cars.values()) {
      const k = car.px == null ? 1 : alpha;
      const x = car.px == null ? car.x : lerp(car.px, car.x, k);
      const y = car.py == null ? car.y : lerp(car.py, car.y, k);
      const a = car.pa == null ? car.a : angleLerp(car.pa, car.a, k);
      const g = world.geo;
      const idx = g.nearest(x, y, guesses.has(car.pid) ? guesses.get(car.pid) : -1, car.layer ?? 0);
      guesses.set(car.pid, idx);
      out.set(car.pid, { x: toX(x), y: g.height[idx], z: toZ(y), a });
    }
    return out;
  }

  function frame(race, dt, events = [], alpha = 1) {
    fps?.tick(dt);
    time += dt;
    if (!world || world.track !== race.track) buildWorld(race.track);
    if (race.phase !== lastPhase) {
      if (race.phase === "countdown") { fx.clear(); guesses.clear(); }
      lastPhase = race.phase;
    }
    const p = poses(race, alpha);
    cars.update(race, p, dt, events);
    world.items.update(race, dt);
    for (const ev of events) {
      if ((ev.kind === "bump" || ev.kind === "wall") && ev.x != null) fx.burst(toX(ev.x), world.geo.height[world.geo.nearest(ev.x, ev.y, -1, race.cars.get(ev.pid)?.layer ?? 0)], toZ(ev.y), 14 + Math.round((ev.power ?? 0.5) * 20));
      else if (ev.kind === "rocketBoom") { fx.burst(toX(ev.x), 0, toZ(ev.y), 50, 12); }
      else if (ev.kind === "finish" && ev.place === 1) {
        const s = world.geo.pts[0];
        for (let k = 0; k < 4; k++) setTimeout(() => fx.firework(s.x + (Math.random() - 0.5) * 30, 25 + Math.random() * 10, s.z + (Math.random() - 0.5) * 30), k * 450);
      }
    }
    const w = engine.width, h = engine.height;
    const views = world.director.frame(race, p, dt, w, h, (pid) => cars.slotOf(pid), events);
    fx.update(dt, [...race.cars.values()].map((car) => ({ car, pose: p.get(car.pid) })), look.rain, views[0].camera.position);
    world.scenery.update(time);
    // Start lights count down with the race; all green at GO.
    if (race.phase === "countdown") world.road.setLights(Math.min(5, Math.max(0, Math.floor((3.5 - race.countdown) / 0.6))), false);
    else world.road.setLights(0, race.phase === "racing" && race.time < 2);
    sunAt.copy(world.director.focus ?? sunAt);
    look.follow(sunAt.x, sunAt.y, sunAt.z);
    engine.render(views);
    hud.update(race, views);
    countdown.update(race);
  }

  function setLow(on) {
    low = on;
    engine.setQuality(on ? "low" : "high");
    cars.setLow(on);
    fx.setLow(on);
    if (world?.scenery.water) world.scenery.water.visible = !on;
    if (world) world.scenery.waterFallback.visible = on || !world.scenery.water;
  }

  return {
    frame,
    setLow,
    setLook(l) { chosenLook = { ...chosenLook, ...l }; if (world) applyLook(); },
    get look() { return { time: look.time, rain: look.rain }; },
    cycleCamera: (pid) => world?.director.cycleMode(pid),
    setSplit(on) { split = on; if (world) world.director.split = on; },
    destroy() {
      hud.destroy();
      engine.dispose();
    },
  };
}
