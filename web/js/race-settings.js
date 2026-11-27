// The host's race settings in the lobby, saved in this browser for next time.
const KEY = "ca-race-settings";

export const RACE_DEFAULTS = {
  catchUp: "low", // off | low | high
};

const ALLOWED = {
  catchUp: ["off", "low", "high"],
};

export function loadRaceSettings() {
  let saved = {};
  try { saved = JSON.parse(localStorage.getItem(KEY) || "{}"); } catch {}
  const s = { ...RACE_DEFAULTS };
  for (const [k, ok] of Object.entries(ALLOWED)) if (ok.includes(saved[k])) s[k] = saved[k];
  return s;
}

function save(s) {
  try { localStorage.setItem(KEY, JSON.stringify(s)); } catch {}
}

// Wires every <select data-setting="…"> inside `root` to `settings`, calling onChange after each change.
export function bindRaceSettings(root, settings, onChange) {
  for (const sel of root.querySelectorAll("select[data-setting]")) {
    const key = sel.dataset.setting;
    sel.value = String(settings[key]);
    sel.addEventListener("change", () => {
      const v = sel.value;
      settings[key] = typeof RACE_DEFAULTS[key] === "number" ? Number(v) : v;
      save(settings);
      onChange?.(key, settings[key]);
    });
  }
}
