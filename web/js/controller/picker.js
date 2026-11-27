// The phone's lobby screen: pick a car shape and a colour, then tap READY.
// The host decides: this only sends requests and shows what the host says back.
import { COLORS, CAR_MODELS } from "../sim/constants.js";
import { t } from "../i18n.js";
import { carIcon } from "../render/car-colors.js";
import { TRACK_LIST } from "../sim/tracks/index.js";
import { trackPreviewSvg } from "../render/track-preview.js";

export function createPicker(root, { onPick, onReady, onVote }) {
  const tracksEl = root.querySelector(".picker-tracks");
  const carsEl = root.querySelector(".picker-cars");
  const colorsEl = root.querySelector(".picker-colors");
  const readyBtn = root.querySelector(".ready-btn");
  let state = { color: 0, model: 0, ready: false, taken: [] };
  let paintedColor = -1;

  for (let m = 0; m < CAR_MODELS; m++) {
    const b = button("car-choice", t("car", { n: m + 1 }));
    b.dataset.model = String(m);
    b.innerHTML = `<img alt="">`;
    b.addEventListener("click", () => onPick({ model: m }));
    carsEl.append(b);
  }
  COLORS.forEach((hex, i) => {
    const b = button("swatch", t(`colour_${i}`));
    b.dataset.color = String(i);
    b.textContent = String(i + 1); // the player number that goes with this colour
    b.style.setProperty("--c", hex);
    b.addEventListener("click", () => onPick({ color: i }));
    colorsEl.append(b);
  });
  readyBtn.addEventListener("click", () => onReady(!state.ready));
  for (const track of TRACK_LIST) {
    const b = button("track-choice", t("voteFor", { track: track.name }));
    b.dataset.track = track.id;
    b.innerHTML = `${trackPreviewSvg(track, 72)}<span>${track.name}</span><small></small>`;
    b.addEventListener("click", () => onVote(track.id));
    tracksEl.append(b);
  }

  const api = {
    // Which parts this game's lobby has: { tracks, cars, colours }.
    configure(parts) {
      tracksEl.classList.toggle("hidden", !parts.tracks);
      carsEl.classList.toggle("hidden", !parts.cars);
      colorsEl.classList.toggle("hidden", !parts.colours);
    },
    // Redraws every label in the current language.
    relabel() {
      for (const b of carsEl.children) b.setAttribute("aria-label", t("car", { n: Number(b.dataset.model) + 1 }));
      TRACK_LIST.forEach((track, i) => tracksEl.children[i]?.setAttribute("aria-label", t("voteFor", { track: track.name })));
      api.update(state);
    },
    // s: { color, model, ready, taken, track, vote, counts } from the host's "you" message.
    update(s) {
      state = s;
      for (const b of tracksEl.children) {
        const id = b.dataset.track;
        const n = s.counts?.[id] ?? 0;
        b.setAttribute("aria-pressed", String(id === s.vote));
        b.classList.toggle("next", id === s.track);
        b.querySelector("small").textContent = n ? (n === 1 ? t("vote") : t("votes", { n })) : "";
      }
      for (const b of colorsEl.children) {
        const i = Number(b.dataset.color);
        const taken = s.taken.includes(i);
        b.disabled = taken || s.ready;
        b.classList.toggle("taken", taken);
        b.setAttribute("aria-pressed", String(i === s.color));
        b.setAttribute("aria-label", taken ? t("taken", { colour: t(`colour_${i}`) }) : t(`colour_${i}`));
      }
      for (const b of carsEl.children) {
        b.disabled = s.ready;
        b.setAttribute("aria-pressed", String(Number(b.dataset.model) === s.model));
      }
      if (paintedColor !== s.color) {
        paintedColor = s.color;
        for (const b of carsEl.children) {
          const img = b.querySelector("img");
          carIcon(Number(b.dataset.model), COLORS[s.color % COLORS.length]).then((url) => { img.src = url; }).catch(() => {});
        }
      }
      readyBtn.textContent = s.ready ? t("notReady") : "READY!";
      readyBtn.classList.toggle("is-ready", s.ready);
      readyBtn.setAttribute("aria-pressed", String(s.ready));
    },
  };
  return api;
}

function button(className, label) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = className;
  b.setAttribute("aria-label", label);
  return b;
}
