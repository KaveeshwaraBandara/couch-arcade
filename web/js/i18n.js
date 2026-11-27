// Picks the language (saved choice, else the browser's, else English) and fills in the page.
// In HTML: data-i18n="key" sets the text, data-i18n-html="key" allows <b>…</b> from our own
// strings, and data-i18n-attr="placeholder:key;aria-label:key2" sets attributes.
import { STRINGS, LANGUAGES } from "./i18n-strings.js";

const KEY = "ca-lang";
const listeners = new Set();

function pick() {
  try {
    const saved = localStorage.getItem(KEY);
    if (STRINGS[saved]) return saved;
  } catch {}
  const wanted = (navigator.languages ?? [navigator.language]).map((l) => String(l).slice(0, 2));
  return wanted.find((l) => STRINGS[l]) ?? "en";
}

let current = pick();

export const lang = () => current;

// The string for `key` in the current language, with {name} placeholders filled in.
export function t(key, vars = {}) {
  const s = STRINGS[current][key] ?? STRINGS.en[key] ?? key;
  return s.replace(/\{(\w+)\}/g, (_, k) => (vars[k] ?? ""));
}

export function applyI18n(root = document) {
  document.documentElement.lang = current;
  for (const el of root.querySelectorAll("[data-i18n]")) el.textContent = t(el.dataset.i18n);
  for (const el of root.querySelectorAll("[data-i18n-html]")) el.innerHTML = t(el.dataset.i18nHtml); // our own strings only
  for (const el of root.querySelectorAll("[data-i18n-attr]")) {
    for (const pair of el.dataset.i18nAttr.split(";")) {
      const [attr, key] = pair.split(":");
      el.setAttribute(attr, t(key));
    }
  }
}

export function setLang(id) {
  if (!STRINGS[id] || id === current) return;
  current = id;
  try { localStorage.setItem(KEY, id); } catch {}
  applyI18n();
  for (const f of listeners) f(id);
}

// Run `f` after the language changes (for text the code writes itself).
export function onLangChange(f) {
  listeners.add(f);
}

// Turns a <select> into the language switch.
export function bindLanguageSelect(select) {
  if (!select) return;
  select.innerHTML = LANGUAGES.map((l) => `<option value="${l.id}" lang="${l.id}">${l.name}</option>`).join("");
  select.value = current;
  select.addEventListener("change", () => setLang(select.value));
  onLangChange((id) => { select.value = id; });
}
