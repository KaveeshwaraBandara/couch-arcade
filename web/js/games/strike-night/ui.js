// Strike Night's parts of the big-screen UI: player cards, the score sheet and pins HUD, and the results.
import { COLORS, playerNumber } from "../../sim/constants.js";
import { escapeHtml } from "../../ui.js";
import { scoreFrames, totalScore } from "./scoring.js";
import { standings } from "./sim/game.js";
import { ballIcon } from "./render/ball-icon.js";

const colorOf = (p) => COLORS[p.color % COLORS.length];
const PLAYING = new Set(["intro", "aim", "rolling", "score"]);
// A colour dot with the player's number in it, for anyone who can't tell the colours apart.
const numDot = (p) => `<i class="dot num" style="background:${colorOf(p)}" aria-hidden="true">${playerNumber(p.color)}</i>`;

export function playerCards(game) {
  return [...game.players.values()].map((p) => ({
    pid: p.pid, name: p.name, kind: p.kind ?? (p.pid.startsWith("kb") ? "keys" : "phone"),
    connected: p.connected !== false, ready: !!p.ready, color: colorOf(p), num: playerNumber(p.color), icon: () => ballIcon(colorOf(p)),
  }));
}

// Called every frame, so it only touches the page when something actually changes.
export function renderHud(el, game) {
  if (!PLAYING.has(game.phase)) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  const html = sheetHtml(game, true) + rackHtml(game) + meterHtml(game);
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}

// The score sheet: a row per bowler, a box per frame (the balls on top, the running score below).
function sheetHtml(game, live) {
  const frames = game.settings.frames;
  const nowPid = live ? game.order[game.turn] : null;
  const head = `<div class="sheet-row head"><span class="nm"></span>${Array.from({ length: frames }, (_, i) => `<span class="fr">${i + 1}</span>`).join("")}<span class="tot"></span></div>`;
  const rows = game.order.map((pid) => {
    const p = game.players.get(pid);
    if (!p) return "";
    const sheet = scoreFrames(p.rolls, frames);
    const now = pid === nowPid;
    const cells = Array.from({ length: frames }, (_, i) => {
      const f = sheet[i];
      const current = now && i + 1 === game.turnFrame;
      return `<span class="fr${current ? " now" : ""}"><span class="marks">${(f?.marks ?? []).map((m) => `<b>${m}</b>`).join("")}</span><span class="run">${f?.total ?? ""}</span></span>`;
    }).join("");
    const away = p.connected === false ? ` <small class="away">away</small>` : "";
    return `<div class="sheet-row${now ? " now" : ""}" style="--c:${colorOf(p)}"><span class="nm">${numDot(p)}${escapeHtml(p.name)}${away}</span>${cells}<span class="tot">${totalScore(p.rolls, frames)}</span></div>`;
  });
  return `<div class="score-sheet" style="--frames:${frames}">${head}${rows.join("")}</div>`;
}

// The pins as dots in their triangle, so everyone can see what's left standing.
const PIN_CELLS = { 7: [1, 1], 8: [3, 1], 9: [5, 1], 10: [7, 1], 4: [2, 2], 5: [4, 2], 6: [6, 2], 2: [3, 3], 3: [5, 3], 1: [4, 4] };
function rackHtml(game) {
  const up = game.pins.filter((p) => p.state === "up").map((p) => p.n);
  const dots = game.pins.map((p) => {
    const [col, row] = PIN_CELLS[p.n];
    return `<i class="${p.state === "up" ? "up" : ""}" style="grid-area:${row} / ${col}"></i>`;
  }).join("");
  const label = up.length ? `Pins standing: ${up.sort((a, b) => a - b).join(", ")}` : "No pins standing";
  return `<div class="rack-mini" role="img" aria-label="${label}">${dots}</div>`;
}

// A keyboard bowler's power meter while they hold ↑.
function meterHtml(game) {
  if (game.charge === null || game.charge === undefined) return "";
  return `<div class="power" aria-hidden="true"><i style="--power:${game.charge.toFixed(2)}"></i></div>`;
}

// The results: a podium for the top three, everyone's score, and the full score sheet.
export function renderResults(el, game) {
  const order = standings(game);
  const total = (p) => totalScore(p.rolls, game.settings.frames);
  const podium = [1, 0, 2].filter((i) => order[i]).map((i) => {
    const p = order[i];
    return `<div class="step p${i + 1}" style="--c:${colorOf(p)}"><img alt="" class="ball-icon" data-color="${colorOf(p)}">
      <span class="who">${escapeHtml(p.name)}</span><div class="block"><span>${i + 1}</span><small>${total(p)}</small></div></div>`;
  }).join("");
  el.innerHTML = `
    <div class="podium" aria-hidden="true">${podium}</div>
    <ol class="results-list">${order.map((p, i) => `<li><span class="place">${i + 1}</span>${numDot(p)}<span class="who">${escapeHtml(p.name)}</span><span class="time">${total(p)} points</span></li>`).join("")}</ol>
    <div class="final-sheet">${sheetHtml(game, false)}</div>`;
  for (const img of el.querySelectorAll("img[data-color]")) ballIcon(img.dataset.color).then((url) => { img.src = url; });
}
