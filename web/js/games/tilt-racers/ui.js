// Tilt Racers' parts of the big-screen UI: player cards, the race HUD, and the results.
import { COLORS, LAPS, standings, formatTime, playerNumber } from "../../sim/index.js";
import { carIcon, carModel } from "../../render/car-colors.js";
import { escapeHtml } from "../../ui.js";

// Phone, keyboard or bot. Remote screens only get the pid, which starts with "kb" or "bot" for those.
const carKind = (c) => c.kind ?? (c.pid.startsWith("kb") ? "keys" : c.pid.startsWith("bot") ? "bot" : "phone");

// A colour dot with the player's number in it (the same number is on their car).
const numDot = (c) => `<i class="dot num" style="background:${COLORS[c.color % COLORS.length]}" aria-hidden="true">${playerNumber(c.color)}</i>`;

// The race's cars as platform player cards.
export function playerCards(race) {
  return [...race.cars.values()].map((c) => {
    const color = COLORS[c.color % COLORS.length];
    return {
      pid: c.pid, name: c.name, kind: carKind(c), connected: c.connected !== false, ready: !!c.ready, ping: c.ping,
      color, num: playerNumber(c.color), icon: () => carIcon(carModel(c), color),
    };
  });
}

// Called every frame, so it only touches the page when the text actually changes.
export function renderHud(el, race) {
  if (race.phase !== "racing" && race.phase !== "countdown") { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  const html = hudHtml(race);
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}

function hudHtml(race) {
  const rows = standings(race).map((c, i) => {
    const lap = c.finished ? "done" : `lap ${Math.max(1, Math.min(LAPS, c.lap))}/${LAPS}`;
    return `<div class="line"><span>${i + 1}</span>${numDot(c)}<span>${escapeHtml(c.name)}</span><span class="lap">${lap}</span></div>`;
  });
  return `<div class="timer">${formatTime(race.time)}</div>${rows.join("")}`;
}

// The results: a podium, everyone's times and laps, and the track record.
export function renderResults(el, race) {
  const order = standings(race);
  const laps = (c) => (c.lapTimes ?? []).map((t) => (t === c.bestLap ? `<b>${formatTime(t)}</b>` : formatTime(t))).join(" · ");
  const r = race.record;
  el.innerHTML = `
    <div class="podium" aria-hidden="true"></div>
    <ol class="results-list">${order.map((c, i) => `<li><span class="place">${i + 1}</span>${numDot(c)}<span class="who">${escapeHtml(c.name)}${laps(c) ? `<span class="laps" title="Each lap; the fastest is in bold">${laps(c)}</span>` : ""}</span><span class="time">${c.finished ? formatTime(c.finishTime) : "DNF"}</span></li>`).join("")}</ol>
    <p class="record" aria-live="polite">${r ? `${r.isNew ? `<span class="new-record">New record!</span> ` : ""}Best lap on ${escapeHtml(race.track.name)}: <b>${formatTime(r.time)}</b> by ${escapeHtml(r.name)}` : ""}</p>`;
  renderPodium(el.querySelector(".podium"), order.slice(0, 3));
}

// The top three on steps of 2nd, 1st, 3rd, each with their car.
function renderPodium(el, top) {
  const order = [1, 0, 2].filter((i) => top[i]);
  el.innerHTML = order
    .map((i) => {
      const c = top[i];
      const color = COLORS[c.color % COLORS.length];
      return `<div class="step p${i + 1}" style="--c:${color}">
        <img alt="" data-model="${carModel(c)}" data-color="${color}">
        <span class="who">${escapeHtml(c.name)}</span>
        <div class="block"><span>${i + 1}</span><small>${c.finished ? formatTime(c.finishTime) : "DNF"}</small></div>
      </div>`;
    })
    .join("");
  for (const img of el.querySelectorAll("img")) {
    carIcon(Number(img.dataset.model), img.dataset.color).then((url) => { img.src = url; }).catch(() => {});
  }
}
