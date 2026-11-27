// The home page: host / join / watch, the game cover, and the live race preview.
import { cleanCode, isRoomCode } from "./net.js";
import { withRelayParam } from "./config.js";
import { TRACKS } from "./sim/tracks/index.js";
import { trackPreviewSvg } from "./render/track-preview.js";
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

// Cover art: a map of the figure-eight track. Also the still picture if the live preview can't run.
document.getElementById("racers-cover").innerHTML = trackPreviewSvg(TRACKS.figure8, 320);
const still = document.getElementById("attract-still");
still.innerHTML = trackPreviewSvg(TRACKS.twisty, 640);

// The live preview loads after everything else, so it never slows the page down. Skipped when
// the person has asked their browser to save data.
function startPreview() {
  if (navigator.connection?.saveData) return;
  import("./attract.js")
    .then(({ startAttract }) => startAttract(document.getElementById("attract")))
    .then(() => still.classList.add("hidden"))
    .catch(() => {}); // no WebGL: the still picture stays
}
if (document.readyState === "complete") setTimeout(startPreview, 300);
else addEventListener("load", () => setTimeout(startPreview, 300));
