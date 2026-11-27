import { test } from "node:test";
import assert from "node:assert/strict";
import { cameraTarget, createCamera, stepCamera, fitZoom, carsToFollow, CAMERA } from "../../web/js/render/camera.js";
import { WORLD_W, WORLD_H } from "../../web/js/sim/constants.js";

const W = 1280, H = 720;
const car = (x, y, extra = {}) => ({ x, y, a: 0, v: 0, ...extra });

test("no cars: show the whole world", () => {
  const t = cameraTarget([], W, H);
  assert.equal(t.zoom, fitZoom(W, H));
  assert.deepEqual([t.x, t.y], [WORLD_W / 2, WORLD_H / 2]);
});

test("a lone car is not zoomed in too far", () => {
  const t = cameraTarget([car(800, 450)], W, H);
  assert.ok(Math.abs(t.zoom - fitZoom(W, H) * CAMERA.maxZoomOverFit) < 1e-9);
});

test("cars at opposite corners: never zoom out past the whole world", () => {
  const t = cameraTarget([car(0, 0), car(WORLD_W, WORLD_H)], W, H);
  assert.equal(t.zoom, fitZoom(W, H));
});

test("two nearby cars are both inside the view with the margin", () => {
  const cars = [car(500, 400), car(700, 500)];
  const t = cameraTarget(cars, W, H);
  const halfW = W / 2 / t.zoom, halfH = H / 2 / t.zoom;
  for (const c of cars) {
    assert.ok(Math.abs(c.x - t.x) <= halfW - CAMERA.margin + 1e-6);
    assert.ok(Math.abs(c.y - t.y) <= halfH - CAMERA.margin + 1e-6);
  }
});

test("the view doesn't wander far past the world edge", () => {
  const t = cameraTarget([car(10, 10)], W, H);
  const halfW = W / 2 / t.zoom;
  assert.ok(t.x - halfW >= -CAMERA.edgeSlack - 1e-6);
});

test("the camera eases toward the target and snaps on the first frame", () => {
  const cam = createCamera();
  stepCamera(cam, { x: 100, y: 100, zoom: 1 }, 1 / 60);
  assert.deepEqual([cam.x, cam.y, cam.zoom], [100, 100, 1]);
  stepCamera(cam, { x: 200, y: 100, zoom: 2 }, 1 / 60);
  assert.ok(cam.x > 100 && cam.x < 200);
  assert.ok(cam.zoom > 1 && cam.zoom < 2);
});

test("follow racing cars only; whole track in the lobby", () => {
  const race = { phase: "racing", cars: new Map([
    ["a", car(0, 0, { finished: true, connected: true })],
    ["b", car(1, 1, { finished: false, connected: true })],
    ["c", car(2, 2, { finished: false, connected: false })],
  ]) };
  assert.deepEqual(carsToFollow(race).map((c) => c.x), [1]);
  race.phase = "lobby";
  assert.deepEqual(carsToFollow(race), []);
});
