// The phone's own settings, saved in this browser so they're there next time.

const KEY = "ca-pad";

export const STEER_MODES = ["tilt", "stick", "buttons"];
export const BOWL_MODES = ["swing", "flick", "buttons"];
export const ARENA_MODES = ["stick", "tilt", "buttons"];
export const PUTT_MODES = ["pull", "swing", "meter"];

export const PAD_DEFAULTS = {
  mode: "tilt", // "tilt" (like a wheel), "stick" (slide a thumb), or "buttons" (◀ ▶)
  sensitivity: 1, // 0.5 (gentle) … 2 (twitchy)
  invert: false,
  vibration: true,
  leftHanded: false, // swap the two sides of the gamepad
  autoGas: false, // easy mode: the car accelerates by itself; GAS is hidden, BRAKE still works
  bowlMode: "swing", // bowling: "swing" (the arm, motion sensors), "flick" (swipe up) or "buttons"
  arenaMode: "stick", // Saucer Sumo: "stick" (thumb down anywhere), "tilt" (like a tray) or "buttons" (8-way pad)
  puttMode: "pull", // mini golf: "pull" (drag back and let go), "swing" (the phone is the putter) or "meter"
};

export function loadPadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    const s = { ...PAD_DEFAULTS, ...saved };
    // Guard against anything odd that got saved.
    s.mode = STEER_MODES.includes(s.mode) ? s.mode : "tilt";
    s.sensitivity = Math.min(2, Math.max(0.5, Number(s.sensitivity) || 1));
    s.invert = !!s.invert;
    s.vibration = !!s.vibration;
    s.leftHanded = !!s.leftHanded;
    s.autoGas = !!s.autoGas;
    s.bowlMode = BOWL_MODES.includes(s.bowlMode) ? s.bowlMode : "swing";
    s.arenaMode = ARENA_MODES.includes(s.arenaMode) ? s.arenaMode : "stick";
    s.puttMode = PUTT_MODES.includes(s.puttMode) ? s.puttMode : "pull";
    return s;
  } catch {
    return { ...PAD_DEFAULTS };
  }
}

export function savePadSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}
