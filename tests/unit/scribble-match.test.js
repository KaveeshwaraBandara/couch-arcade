// Scribble Rush: judging typed guesses (games/scribble-rush/sim/match.js) and the word lists.
import { test } from "node:test";
import assert from "node:assert/strict";
import { judge, squash, letters, distance, tidyGuess, shownWord } from "../../web/js/games/scribble-rush/sim/match.js";
import { WORDS, LEVELS } from "../../web/js/games/scribble-rush/words.js";

test("a right guess forgives capitals, spaces, hyphens, articles and plurals", () => {
  assert.equal(judge("Kite", "kite"), "right");
  assert.equal(judge("  the kite ", "kite"), "right");
  assert.equal(judge("kites", "kite"), "right");
  assert.equal(judge("tuk tuk", "tuk-tuk|tuktuk|three wheeler"), "right");
  assert.equal(judge("TukTuk", "tuk-tuk|tuktuk|three wheeler"), "right");
  assert.equal(judge("three-wheeler", "tuk-tuk|tuktuk|three wheeler"), "right");
  assert.equal(judge("ice-cream", "ice cream"), "right");
  assert.equal(judge("is it a kite?", "kite"), "right");
  assert.equal(judge("boxes", "box"), "right");
});

test("a long list of guesses in one message doesn't count", () => {
  assert.equal(judge("cat dog fish bird kite sun moon", "kite"), "wrong");
});

test("a letter or two off is close, not right; short words must be exact", () => {
  assert.equal(judge("elefant", "elephant"), "close");
  assert.equal(judge("giraff", "giraffe"), "close");
  assert.equal(judge("car", "cat"), "wrong"); // three letters: too easy to fish for
  assert.equal(judge("zebra", "elephant"), "wrong");
  assert.equal(judge("", "cat"), "wrong");
});

test("Sinhala guesses match with or without the zero-width joiner", () => {
  const word = "ප්‍රදීපාගාරය";
  assert.equal(judge(word, word, "si"), "right");
  assert.equal(judge(word.replace(/‍/g, ""), word, "si"), "right");
  assert.equal(judge("අලි", "අලියා|අලි", "si"), "right");
  assert.equal(judge("සමනලය", "සමනලයා", "si"), "close");
});

test("edit distance", () => {
  assert.equal(distance("kitten", "sitting"), 3);
  assert.equal(distance("abc", "abc"), 0);
  assert.ok(distance("a", "abcdefgh", 2) > 2);
});

test("guesses are tidied to one short line", () => {
  assert.equal(tidyGuess("  hello\n\tthere  "), "hello there");
  assert.equal(tidyGuess("x".repeat(80)).length, 32);
});

test("hint letters keep spaces and hyphens as gaps", () => {
  const l = letters("tuk-tuk|tuktuk");
  assert.equal(l.length, 7);
  assert.equal(l.filter((x) => x.gap).length, 1);
  assert.equal(letters("ice cream").filter((x) => !x.gap).length, 8);
});

test("every list has enough words, none repeated, none that squash to nothing", () => {
  for (const lang of Object.keys(WORDS)) {
    const seen = new Set();
    for (const level of LEVELS) {
      const list = WORDS[lang][level];
      assert.ok(list.length >= 30, `${lang} ${level} has ${list.length}`);
      for (const w of list) {
        const key = squash(shownWord(w));
        assert.ok(key.length >= 2, `${lang}: "${w}"`);
        assert.ok(!seen.has(key), `${lang}: "${w}" is in twice`);
        seen.add(key);
      }
    }
  }
});
