// Lagoon Links' parts of the big-screen UI: player cards, the HUD (the hole, the clock and everyone's
// strokes), the scorecard between holes, and the results.
import { COLORS, playerNumber } from "../../sim/constants.js";
import { escapeHtml } from "../../ui.js";
import { HOLES } from "./holes.js";
import { HURRY_AT, MAX_STROKES } from "./constants.js";
import { standings } from "./sim/game.js";
import { golfBallIcon } from "./render/ball-icon.js";

const colorOf = (p) => COLORS[p.color % COLORS.length];
const numDot = (p) => `<i class="dot num" style="background:${colorOf(p)}" aria-hidden="true">${playerNumber(p.color)}</i>`;
const parOf = (game, i) => HOLES[game.holes[i]]?.par ?? 3;

export function playerCards(game) {
  return [...game.players.values()].map((p) => ({
    pid: p.pid, name: p.name, kind: p.kind ?? "phone",
    connected: p.connected !== false, ready: !!p.ready, color: colorOf(p), num: playerNumber(p.color), icon: () => golfBallIcon(colorOf(p)),
  }));
}

// Strokes and par over the holes played so far. Works on the host's game and a remote screen's copy.
function totalsOf(game, p) {
  let strokes = 0, par = 0;
  (p.scores ?? []).forEach((s, i) => { if (s != null) { strokes += s; par += parOf(game, i); } });
  return { strokes, toPar: strokes - par };
}
const toParText = (d) => (d === 0 ? "E" : d > 0 ? `+${d}` : `−${-d}`);

// Called every frame, so it only touches the page when something actually changes.
export function renderHud(el, game) {
  const on = game.phase === "intro" || game.phase === "play" || game.phase === "scorecard";
  if (!on) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  const html = game.phase === "scorecard" ? scorecardHtml(game, game.index) : liveHtml(game);
  el.classList.toggle("links-card-mode", game.phase === "scorecard");
  if (el.dataset.html !== html) { el.innerHTML = html; el.dataset.html = html; }
}

function liveHtml(game) {
  const def = HOLES[game.holes[game.index]];
  const limit = game.settings?.time ?? 0;
  let clock = "";
  if (limit > 0 && game.phase === "play") {
    const left = Math.max(0, Math.ceil(limit - game.timer));
    clock = `<span class="links-clock${left <= HURRY_AT ? " hurry" : ""}" role="timer">${Math.floor(left / 60)}:${String(left % 60).padStart(2, "0")}</span>`;
  }
  const rows = game.order.map((pid) => {
    const p = game.players.get(pid);
    if (!p) return "";
    const { toPar } = totalsOf(game, p);
    const now = p.scores?.[game.index];
    const state = now != null ? `<b class="in" title="Holed">${now}</b>` : `<b>${p.strokes ?? 0}</b>`;
    const away = p.connected === false ? ` <small class="away">away</small>` : "";
    const meter = p.charge != null ? `<span class="links-meter" aria-hidden="true"><i style="--power:${p.charge.toFixed(2)}"></i></span>` : "";
    return `<li class="${now != null ? "done" : ""}" style="--c:${colorOf(p)}">${numDot(p)}<span class="nm">${escapeHtml(p.name)}${away}</span>${meter}
      <span class="strokes" aria-label="${p.strokes ?? 0} strokes on this hole">${state}</span><span class="topar">${toParText(toPar)}</span></li>`;
  }).join("");
  return `<div class="links-hole"><span>Hole ${game.index + 1}<small>of ${game.holes.length}</small></span><span class="par">Par ${def?.par ?? ""}</span>${clock}</div>
    <div class="links-name">${escapeHtml(def?.name ?? "")}</div>
    <ol class="links-board"><li class="head" aria-hidden="true"><span class="nm"></span><span class="strokes">Hole</span><span class="topar">Total</span></li>${rows}</ol>`;
}

// The scorecard: a column per hole, a row per player, coloured like a real card (birdies circled,
// bogeys boxed). `upTo`: the hole just finished (later holes are left blank).
function scorecardHtml(game, upTo) {
  const n = game.holes.length;
  const cols = Array.from({ length: n }, (_, i) => i);
  const head = `<tr><th scope="col">Hole</th>${cols.map((i) => `<th scope="col" class="${i === upTo ? "now" : ""}">${i + 1}</th>`).join("")}<th scope="col">Total</th></tr>
    <tr class="par"><th scope="row">Par</th>${cols.map((i) => `<td>${parOf(game, i)}</td>`).join("")}<td>${cols.reduce((s, i) => s + parOf(game, i), 0)}</td></tr>`;
  const order = standings(game);
  const body = order.map((p) => {
    const { strokes, toPar } = totalsOf(game, p);
    const cells = cols.map((i) => {
      const s = p.scores?.[i];
      if (s == null || i > upTo) return `<td></td>`;
      const d = s - parOf(game, i);
      const cls = s === 1 ? "ace" : d <= -2 ? "eagle" : d === -1 ? "birdie" : d === 0 ? "" : d === 1 ? "bogey" : "worse";
      return `<td class="${cls}${s > MAX_STROKES ? " picked" : ""}"><span>${s}</span></td>`;
    }).join("");
    return `<tr style="--c:${colorOf(p)}"><th scope="row">${numDot(p)}${escapeHtml(p.name)}</th>${cells}<td class="tot">${strokes}<small>${toParText(toPar)}</small></td></tr>`;
  }).join("");
  return `<div class="links-card"><div class="links-card-title">${game.phase === "scorecard" ? `After hole ${upTo + 1}` : "Scorecard"}</div>
    <table class="links-table">${head}${body}</table>
    <p class="links-key"><span class="birdie"><span>3</span></span> birdie or better · <span class="bogey"><span>4</span></span> over par · 7: picked up</p></div>`;
}

// The results: a podium for the top three, then everyone's total, then the whole scorecard.
export function renderResults(el, game) {
  const order = standings(game);
  const podium = [1, 0, 2].filter((i) => order[i]).map((i) => {
    const p = order[i];
    const { strokes, toPar } = totalsOf(game, p);
    return `<div class="step p${i + 1}" style="--c:${colorOf(p)}"><img alt="" class="golf-icon" data-color="${colorOf(p)}">
      <span class="who">${escapeHtml(p.name)}</span><div class="block"><span>${i + 1}</span><small>${strokes} (${toParText(toPar)})</small></div></div>`;
  }).join("");
  el.innerHTML = `
    <div class="podium" aria-hidden="true">${podium}</div>
    <ol class="results-list">${order.map((p, i) => {
      const { strokes, toPar } = totalsOf(game, p);
      return `<li><span class="place">${i + 1}</span>${numDot(p)}<span class="who">${escapeHtml(p.name)}</span><span class="time">${strokes} strokes · ${toParText(toPar)}</span></li>`;
    }).join("")}</ol>
    <div class="final-card">${scorecardHtml(game, game.holes.length - 1)}</div>`;
  for (const img of el.querySelectorAll("img[data-color]")) golfBallIcon(img.dataset.color).then((url) => { img.src = url; });
}
