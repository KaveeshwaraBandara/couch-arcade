// The home page: a game-style main menu to host, join or watch, and the game list.
import { cleanCode, isRoomCode } from "./net.js";
import { withRelayParam } from "./config.js";
import { registerSiteWorker } from "./site-worker.js";
import { startAnalytics } from "./analytics.js";
import { t, applyI18n, bindLanguageSelect } from "./i18n.js";

window.__caStarted = true; // the page's script runs: no "old browser" message (see the HTML)

applyI18n();
bindLanguageSelect(document.getElementById("lang"));

registerSiteWorker();
// The privacy note only mentions analytics when it's really switched on.
if (startAnalytics()) document.getElementById("analytics-note").hidden = false;

// Keep ?relay= on links (handy when testing against a local relay), and each card's game.
for (const a of document.querySelectorAll("#host-link, [data-host-link]")) {
  a.href = withRelayParam(a.dataset.game ? `host.html?game=${a.dataset.game}` : "host.html");
}

// Join or watch with a code.
function codeForm(formId, inputId, page) {
  const field = document.getElementById(inputId);
  field.addEventListener("input", () => {
    field.value = cleanCode(field.value).slice(0, 4);
    field.setCustomValidity("");
  });
  document.getElementById(formId).addEventListener("submit", (e) => {
    e.preventDefault();
    const code = cleanCode(field.value);
    if (isRoomCode(code)) location.href = withRelayParam(`${page}?room=${code}`);
    else {
      field.setCustomValidity(t("codeInvalid"));
      field.reportValidity();
    }
  });
}
codeForm("join-form", "join-code", "play.html");
codeForm("watch-form", "watch-code", "screen.html");

// ---------- The main menu ----------
// A vertical list of tabs like a console's title screen: arrow keys (or a TV remote's d-pad)
// move between them, and each one shows its panel on the right.
const tabs = [...document.querySelectorAll("#main-menu [role=tab]")];
function select(tab, focus = false) {
  for (const t of tabs) {
    const on = t === tab;
    t.setAttribute("aria-selected", String(on));
    t.tabIndex = on ? 0 : -1;
    document.getElementById(t.getAttribute("aria-controls")).hidden = !on;
  }
  if (focus) tab.focus();
}
for (const tab of tabs) {
  tab.addEventListener("click", () => {
    select(tab);
    // On narrow screens the panel is below the menu: bring it into view.
    if (matchMedia("(max-width: 860px)").matches) document.getElementById(tab.getAttribute("aria-controls")).scrollIntoView({ behavior: "smooth", block: "start" });
  });
  tab.addEventListener("keydown", (e) => {
    const i = tabs.indexOf(tab);
    const next = { ArrowDown: i + 1, ArrowUp: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
    if (next == null) return;
    e.preventDefault();
    select(tabs[(next + tabs.length) % tabs.length], true);
  });
}
// Links like #panel-how (and the top bar's) open their panel.
function fromHash() {
  const tab = tabs.find((t) => `#${t.getAttribute("aria-controls")}` === location.hash);
  if (tab) select(tab);
  return !!tab;
}
addEventListener("hashchange", fromHash);
// A phone that lands here most likely wants to join a room someone else started.
if (!fromHash()) select(matchMedia("(pointer: coarse) and (max-width: 700px)").matches ? tabs[1] : tabs[0]);

// The background slowly moves between a sunset and a night shot of the race (one still frame
// for people who prefer less motion).
const shots = [...document.querySelectorAll(".title-bg .shot")];
if (!matchMedia("(prefers-reduced-motion: reduce)").matches && shots.length > 1) {
  let shown = 0;
  setInterval(() => {
    if (document.hidden) return;
    shots[shown].classList.remove("on");
    shown = (shown + 1) % shots.length;
    shots[shown].classList.add("on");
  }, 9000);
}
