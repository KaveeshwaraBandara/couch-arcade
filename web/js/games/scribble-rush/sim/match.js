// Is a guess right, or close? Guesses are typed on phones, so this forgives what phones do:
// capitals, extra spaces, hyphens, "a"/"the" in front, a plural, and (in Sinhala) the invisible
// joiner some keyboards put inside letters like ක්‍ර and others leave out.
// No DOM: the host, phones and the tests all use it.

const JOINERS = /[​-‍﻿]/g; // zero-width space, non-joiner, joiner, BOM
const PUNCT = /[\s\-_'’".,!?;:()[\]{}/\\]+/g;
const ARTICLES = /^(a|an|the)\s+/;

// The answers a word accepts ("tuk-tuk|tuktuk" → both), as typed.
export const answersOf = (word) => word.split("|");
// The word as shown when it's revealed.
export const shownWord = (word) => answersOf(word)[0];

// What's compared: lower case, no joiners, no spaces or punctuation.
export function squash(text) {
  return String(text).normalize("NFC").toLowerCase().replace(JOINERS, "").replace(ARTICLES, "").replace(PUNCT, "");
}

// Tidies a guess for showing on the big screen: one line, no joiners at the ends, at most `max`.
export function tidyGuess(text, max = 32) {
  return String(text).normalize("NFC").replace(/[\u0000-\u001f\u007f]/g, " ").replace(/\s+/g, " ").trim().slice(0, max);
}

// Edit distance (insert, delete, change one character), stopping early past `limit`.
export function distance(a, b, limit = 3) {
  const A = [...a], B = [...b];
  if (Math.abs(A.length - B.length) > limit) return limit + 1;
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const row = [i];
    let best = i;
    for (let j = 1; j <= B.length; j++) {
      row[j] = Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (A[i - 1] === B[j - 1] ? 0 : 1));
      best = Math.min(best, row[j]);
    }
    if (best > limit) return limit + 1;
    prev = row;
  }
  return prev[B.length];
}

const plural = (a, b) => a === `${b}s` || a === `${b}es` || b === `${a}s` || b === `${a}es`;

// "right", "close" or "wrong". A guess is right if it is one of the answers (or its plural), or
// says it inside a short sentence ("is it a kite?"). Close is a letter or two off.
export function judge(guess, word, lang = "en") {
  const answers = answersOf(word).map(squash).filter(Boolean);
  const g = squash(guess);
  if (!g) return "wrong";
  for (const a of answers) {
    if (g === a || (lang === "en" && plural(g, a))) return "right";
  }
  // A few words around the answer: "is it a kite" or "kite!!". Not a long list of guesses.
  const words = tidyGuess(guess, 64).split(" ").map(squash).filter(Boolean);
  for (const a of answers) {
    const n = answersOf(word).find((w) => squash(w) === a).trim().split(/[\s-]+/).length;
    if (words.length > n + 3) continue;
    for (let i = 0; i + n <= words.length; i++) {
      const run = words.slice(i, i + n).join("");
      if (run === a || (lang === "en" && plural(run, a))) return "right";
    }
  }
  for (const a of answers) {
    const len = [...a].length;
    const allowed = len <= 3 ? 0 : len <= 6 ? 1 : 2;
    if (allowed && distance(g, a, allowed) <= allowed) return "close";
  }
  return "wrong";
}

// The word's letters, for the hint under the drawing: [{ ch, gap }] where gap marks spaces and
// hyphens (always shown). Letters are what a reader sees as one (ක්‍රි is a few of them in
// Unicode, which is fine for a hint).
export function letters(word) {
  const text = shownWord(word).normalize("NFC");
  const parts = typeof Intl !== "undefined" && Intl.Segmenter
    ? [...new Intl.Segmenter(undefined, { granularity: "grapheme" }).segment(text)].map((s) => s.segment)
    : [...text];
  return parts.map((ch) => ({ ch, gap: /[\s-]/.test(ch) }));
}
