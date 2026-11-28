// Saucer Sumo's parts of the big-screen UI: player cards, the HUD (round and everyone's wins,
// who's still on the arena) and the results.
import { COLORS, playerNumber } from "../../sim/constants.js";
import { escapeHtml } from "../../ui.js";
import { standings, isPlaying } from "./sim/game.js";
import { saucerIcon } from "./render/saucer-icon.js";

const colorOf = (p) => COLORS[p.color % COLORS.length];
const numDot = (p) => `<i class="dot num" style="background:${colorOf(p)}" aria-hidden="true">${playerNumber(p.color)}</i>`;

export function playerCards(game) {
  return [...game.players.values()].map((p) => ({
    pid: p.pid, name: p.name, kind: p.kind ?? "phone",
    connected: p.connected !== false, ready: !!p.ready, color: colorOf(p), num: playerNumber(p.color), icon: () => saucerIcon(colorOf(p)),
  }));
}

// Called every frame, so it only touches the page when something actually changes.
export function renderHud(el, game) {
  if (!isPlaying(game)) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  const need = game.settings?.wins ?? 3;
  const alive = new Map((game.saucers ?? []).map((s) => [s.pid, s.alive && !s.falling]));
  const rows = game.order.map((pid) => {
    const p = game.players.get(pid);
    if (!p) return "";
    const pips = Array.from({ length: need }, (_, i) => `<b class="${i < p.wins ? "won" : ""}"></b>`).join("");
    const out = alive.get(pid) === false;
    const away = p.connected === false ? ` <small class="away">away</small>` : "";
    return `<li class="${out ? "out" : ""}" style="--c:${colorOf(p)}">${numDot(p)}<span class="nm">${escapeHtml(p.name)}${away}</span>
      <span class="pips" role="img" aria-label="${p.wins} of ${need} round wins">${pips}</span>${out ? `<span class="tag">OUT</span>` : ""}</li>`;
  }).join("");
  const html = `<div class="sumo-round">Round ${game.round}<small>First to ${need}</small></div><ol class="sumo-board">${rows}</ol>`;
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}

// The results: a podium for the top three, then everyone's round wins, knock-outs and falls.
export function renderResults(el, game) {
  const order = standings(game);
  const podium = [1, 0, 2].filter((i) => order[i]).map((i) => {
    const p = order[i];
    return `<div class="step p${i + 1}" style="--c:${colorOf(p)}"><img alt="" class="saucer-icon" data-color="${colorOf(p)}">
      <span class="who">${escapeHtml(p.name)}</span><div class="block"><span>${i + 1}</span><small>${p.wins} wins</small></div></div>`;
  }).join("");
  const plural = (n, one, many) => `${n} ${n === 1 ? one : many}`;
  el.innerHTML = `
    <div class="podium" aria-hidden="true">${podium}</div>
    <ol class="results-list">${order.map((p, i) => `<li><span class="place">${i + 1}</span>${numDot(p)}<span class="who">${escapeHtml(p.name)}</span>
      <span class="time">${plural(p.wins, "round", "rounds")} · ${plural(p.kos, "knock-out", "knock-outs")} · ${plural(p.falls, "fall", "falls")}</span></li>`).join("")}</ol>`;
  for (const img of el.querySelectorAll("img[data-color]")) saucerIcon(img.dataset.color).then((url) => { img.src = url; });
}
