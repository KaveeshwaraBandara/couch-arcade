import { test } from "node:test";
import assert from "node:assert/strict";
import { STRINGS, LANGUAGES } from "../../web/js/i18n-strings.js";

test("every language has every string, with the same {placeholders}", () => {
  const holes = (s) => [...s.matchAll(/\{(\w+)\}/g)].map((m) => m[1]).sort();
  for (const { id } of LANGUAGES) {
    assert.ok(STRINGS[id], id);
    for (const [key, en] of Object.entries(STRINGS.en)) {
      assert.ok(typeof STRINGS[id][key] === "string" && STRINGS[id][key].length > 0, `${id}.${key} is missing`);
      assert.deepEqual(holes(STRINGS[id][key]), holes(en), `${id}.${key} placeholders`);
    }
    assert.deepEqual(Object.keys(STRINGS[id]).sort(), Object.keys(STRINGS.en).sort(), `${id} has no extra keys`);
  }
});

test("only <b> is used in the strings that allow HTML", () => {
  for (const { id } of LANGUAGES) {
    for (const [key, s] of Object.entries(STRINGS[id])) {
      const tags = [...s.matchAll(/<\/?([a-z]+)/g)].map((m) => m[1]);
      if (key.endsWith("_html")) assert.ok(tags.every((tag) => tag === "b"), `${id}.${key}`);
      else assert.deepEqual(tags, [], `${id}.${key} has no HTML`);
    }
  }
});
