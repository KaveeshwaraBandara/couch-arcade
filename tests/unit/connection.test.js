import { test } from "node:test";
import assert from "node:assert/strict";
import { connectionLevel } from "../../web/js/controller/connection.js";

test("connection dot: green under 150 ms, yellow under 400 ms, red otherwise or when lost", () => {
  assert.equal(connectionLevel(20), "good");
  assert.equal(connectionLevel(149), "good");
  assert.equal(connectionLevel(150), "ok");
  assert.equal(connectionLevel(399), "ok");
  assert.equal(connectionLevel(400), "bad");
  assert.equal(connectionLevel(null), "bad");
});
