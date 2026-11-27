// Strike Night's lobby setting (game length), remembered on this computer.
import { FRAME_CHOICES } from "./constants.js";

const KEY = "ca-strike-night";

export function loadBowlingSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    return { frames: FRAME_CHOICES.includes(saved.frames) ? saved.frames : FRAME_CHOICES[0] };
  } catch {
    return { frames: FRAME_CHOICES[0] };
  }
}

export function saveBowlingSettings(settings) {
  try { localStorage.setItem(KEY, JSON.stringify(settings)); } catch {}
}
