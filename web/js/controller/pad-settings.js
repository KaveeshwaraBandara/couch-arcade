// The phone's own settings, saved in this browser so they're there next time.

const KEY = "ca-pad";

export const PAD_DEFAULTS = {
  mode: "tilt", // "tilt" or "buttons"
  sensitivity: 1, // 0.5 (gentle) … 2 (twitchy)
  invert: false,
  vibration: true,
  leftHanded: false, // buttons mode: put the controls under the left thumb
};

export function loadPadSettings() {
  try {
    const saved = JSON.parse(localStorage.getItem(KEY) || "{}");
    const s = { ...PAD_DEFAULTS, ...saved };
    // Guard against anything odd that got saved.
    s.mode = s.mode === "buttons" ? "buttons" : "tilt";
    s.sensitivity = Math.min(2, Math.max(0.5, Number(s.sensitivity) || 1));
    s.invert = !!s.invert;
    s.vibration = !!s.vibration;
    s.leftHanded = !!s.leftHanded;
    return s;
  } catch {
    return { ...PAD_DEFAULTS };
  }
}

export function savePadSettings(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}
