// The shared-screen camera: smoothly pans and zooms so every racing car stays in view.
// Pure maths (no PixiJS), so it can be tested in Node.
import { WORLD_W, WORLD_H } from "../sim/constants.js";

export const CAMERA = {
  margin: 190, // world units kept clear around the cars
  lookAhead: 0.5, // seconds: also frame where the cars are about to be
  maxZoomOverFit: 2.1, // never zoom in more than this times the "whole track" zoom
  edgeSlack: 140, // how far past the world edge the view may go (there's grass out there)
  follow: 2.6, // how quickly the camera catches up (higher = snappier)
};

export function createCamera() {
  return { x: WORLD_W / 2, y: WORLD_H / 2, zoom: 0 }; // zoom 0 = snap on the first frame
}

// The zoom that shows the whole world.
export function fitZoom(screenW, screenH) {
  return Math.min(screenW / WORLD_W, screenH / WORLD_H);
}

// Where the camera wants to be. `cars` are the cars to keep in view ([] = show the whole track).
export function cameraTarget(cars, screenW, screenH) {
  const fit = fitZoom(screenW, screenH);
  if (!cars.length) return { x: WORLD_W / 2, y: WORLD_H / 2, zoom: fit };

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const add = (x, y) => {
    minX = Math.min(minX, x); maxX = Math.max(maxX, x);
    minY = Math.min(minY, y); maxY = Math.max(maxY, y);
  };
  for (const c of cars) {
    add(c.x, c.y);
    const v = c.v || 0;
    add(c.x + Math.cos(c.a) * v * CAMERA.lookAhead, c.y + Math.sin(c.a) * v * CAMERA.lookAhead);
  }
  const w = maxX - minX + CAMERA.margin * 2;
  const h = maxY - minY + CAMERA.margin * 2;
  const zoom = clamp(Math.min(screenW / w, screenH / h), fit, fit * CAMERA.maxZoomOverFit);
  return keepInWorld({ x: (minX + maxX) / 2, y: (minY + maxY) / 2, zoom }, screenW, screenH);
}

// Moves the view so it doesn't wander far past the edge of the world.
function keepInWorld(t, screenW, screenH) {
  const halfW = screenW / 2 / t.zoom, halfH = screenH / 2 / t.zoom;
  const s = CAMERA.edgeSlack;
  t.x = halfW * 2 >= WORLD_W + s * 2 ? WORLD_W / 2 : clamp(t.x, halfW - s, WORLD_W - halfW + s);
  t.y = halfH * 2 >= WORLD_H + s * 2 ? WORLD_H / 2 : clamp(t.y, halfH - s, WORLD_H - halfH + s);
  return t;
}

// Eases the camera toward the target. Zoom eases in log space so zooming in and out feel the same.
export function stepCamera(cam, target, dt) {
  if (!cam.zoom) { Object.assign(cam, target); return cam; }
  const k = 1 - Math.exp(-dt * CAMERA.follow);
  cam.x += (target.x - cam.x) * k;
  cam.y += (target.y - cam.y) * k;
  cam.zoom = Math.exp(Math.log(cam.zoom) + (Math.log(target.zoom) - Math.log(cam.zoom)) * k);
  return cam;
}

// Which cars the camera should follow in each phase of the race.
export function carsToFollow(race) {
  if (race.phase === "lobby" || race.phase === "results") return [];
  const cars = [...race.cars.values()].filter((c) => c.connected !== false);
  const racing = cars.filter((c) => !c.finished);
  return racing.length ? racing : cars;
}

function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}
