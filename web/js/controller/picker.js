// The phone's lobby screen: pick a car shape and a colour, then tap READY.
// The host decides: this only sends requests and shows what the host says back.
import { COLORS, COLOR_NAMES, CAR_MODELS } from "../sim/constants.js";
import { carIcon } from "../render/car-colors.js";

export function createPicker(root, { onPick, onReady }) {
  const carsEl = root.querySelector(".picker-cars");
  const colorsEl = root.querySelector(".picker-colors");
  const readyBtn = root.querySelector(".ready-btn");
  let state = { color: 0, model: 0, ready: false, taken: [] };
  let paintedColor = -1;

  for (let m = 0; m < CAR_MODELS; m++) {
    const b = button("car-choice", `Car ${m + 1}`);
    b.dataset.model = String(m);
    b.innerHTML = `<img alt="">`;
    b.addEventListener("click", () => onPick({ model: m }));
    carsEl.append(b);
  }
  COLORS.forEach((hex, i) => {
    const b = button("swatch", COLOR_NAMES[i]);
    b.dataset.color = String(i);
    b.style.setProperty("--c", hex);
    b.addEventListener("click", () => onPick({ color: i }));
    colorsEl.append(b);
  });
  readyBtn.addEventListener("click", () => onReady(!state.ready));

  return {
    // s: { color, model, ready, taken } from the host's "you" message.
    update(s) {
      state = s;
      for (const b of colorsEl.children) {
        const i = Number(b.dataset.color);
        const taken = s.taken.includes(i);
        b.disabled = taken || s.ready;
        b.classList.toggle("taken", taken);
        b.setAttribute("aria-pressed", String(i === s.color));
        b.setAttribute("aria-label", `${COLOR_NAMES[i]}${taken ? " (taken)" : ""}`);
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
      readyBtn.textContent = s.ready ? "Not ready yet" : "READY!";
      readyBtn.classList.toggle("is-ready", s.ready);
      readyBtn.setAttribute("aria-pressed", String(s.ready));
    },
  };
}

function button(className, label) {
  const b = document.createElement("button");
  b.type = "button";
  b.className = className;
  b.setAttribute("aria-label", label);
  return b;
}
