// Viewer settings for the big screen, saved in this browser: screen shake, sound and captions.

const read = (key, fallback) => {
  try {
    const v = localStorage.getItem(key);
    return v === null ? fallback : v === "1";
  } catch {
    return fallback;
  }
};
const write = (key, on) => {
  try { localStorage.setItem(key, on ? "1" : "0"); } catch {}
};

export const settings = {
  shake: read("ca-shake", true),
  sound: read("ca-sound", true),
  music: read("ca-music", true),
  captions: read("ca-captions", false), // words for the sound cues (render/captions.js)
};

export function setSetting(key, on) {
  settings[key] = on;
  write(`ca-${key}`, on);
}

// People who ask their device for less motion get no screen shake, whatever the setting says.
export function prefersReducedMotion() {
  return typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches;
}

export function shakeEnabled() {
  return settings.shake && !prefersReducedMotion();
}

// Wires an on/off button to a setting. `label(on)` gives the button text.
export function bindToggle(button, key, label, onChange) {
  if (!button) return;
  const paint = () => {
    button.textContent = label(settings[key]);
    button.setAttribute("aria-pressed", String(settings[key]));
  };
  paint();
  button.addEventListener("click", () => {
    setSetting(key, !settings[key]);
    paint();
    onChange?.(settings[key]);
  });
}
