// Feedback you can feel: vibration patterns on phones that support them (Android), and a
// flash around the screen edge in your car's colour on phones that don't (iPhone Safari has
// no web vibration).

// Milliseconds: vibrate, pause, vibrate, …
export const PATTERNS = {
  bump: [35],
  boost: [60, 40, 60],
  lap: [120, 60, 120],
  finish: [200, 80, 200, 80, 400],
  item: [20, 40, 20, 40, 20],
  hit: [160, 60, 160],
};

export const canVibrate = () => typeof navigator.vibrate === "function";

export function feel(kind, { enabled, flashEl }) {
  if (!enabled) return;
  if (canVibrate()) {
    try { navigator.vibrate(PATTERNS[kind] ?? PATTERNS.bump); } catch {}
    return;
  }
  if (!flashEl) return;
  // Restart the flash animation; data-kind picks its length and pulses in CSS.
  flashEl.dataset.kind = PATTERNS[kind] ? kind : "bump";
  flashEl.classList.remove("on");
  void flashEl.offsetWidth;
  flashEl.classList.add("on");
}
