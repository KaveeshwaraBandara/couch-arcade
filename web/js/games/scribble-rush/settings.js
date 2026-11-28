// Scribble Rush's lobby settings (rounds, time to draw, the word list and how guesses are made),
// remembered on this computer.
import { ROUNDS_CHOICES, DRAW_TIME_CHOICES, LANGS, GUESS_MODES } from "./constants.js";

const KEY = "ca-scribble-rush";
const DEFAULTS = { rounds: ROUNDS_CHOICES[0], time: DRAW_TIME_CHOICES[0], lang: LANGS[0], mode: GUESS_MODES[0] };

export function loadScribbleSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      rounds: ROUNDS_CHOICES.includes(s.rounds) ? s.rounds : DEFAULTS.rounds,
      time: DRAW_TIME_CHOICES.includes(s.time) ? s.time : DEFAULTS.time,
      lang: LANGS.includes(s.lang) ? s.lang : DEFAULTS.lang,
      mode: GUESS_MODES.includes(s.mode) ? s.mode : DEFAULTS.mode,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveScribbleSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
}
