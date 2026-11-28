// Lagoon Links' lobby settings (how many holes, the clock per hole, computer players and how good
// they are), remembered on this computer.
import { HOLES_CHOICES, HOLE_TIME_CHOICES, BOT_CHOICES, BOT_SKILLS } from "./constants.js";

const KEY = "ca-lagoon-links";
const DEFAULTS = { holes: HOLES_CHOICES[0], time: HOLE_TIME_CHOICES[0], bots: BOT_CHOICES[0], skill: "normal" };

export function loadLinksSettings() {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || "{}");
    return {
      holes: HOLES_CHOICES.includes(s.holes) ? s.holes : DEFAULTS.holes,
      time: HOLE_TIME_CHOICES.includes(s.time) ? s.time : DEFAULTS.time,
      bots: BOT_CHOICES.includes(s.bots) ? s.bots : DEFAULTS.bots,
      skill: BOT_SKILLS.includes(s.skill) ? s.skill : DEFAULTS.skill,
    };
  } catch {
    return { ...DEFAULTS };
  }
}

export function saveLinksSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
}
