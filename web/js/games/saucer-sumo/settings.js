// Saucer Sumo's lobby settings (rounds to win, computer players, how good they are), remembered
// on this computer.
import { WINS_CHOICES, BOT_CHOICES, BOT_SKILLS } from "./constants.js";

const KEY = "ca-saucer-sumo";
const DEFAULTS = { wins: WINS_CHOICES[0], bots: BOT_CHOICES[0], skill: "normal" };

export function loadSumoSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      wins: WINS_CHOICES.includes(s.wins) ? s.wins : DEFAULTS.wins,
      bots: BOT_CHOICES.includes(s.bots) ? s.bots : DEFAULTS.bots,
      skill: BOT_SKILLS.includes(s.skill) ? s.skill : DEFAULTS.skill,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveSumoSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
}
