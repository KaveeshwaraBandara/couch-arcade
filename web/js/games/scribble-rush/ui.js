// Scribble Rush's parts of the big-screen UI: player cards, the HUD round the paper (scores on
// the left, the hint and the clock above, the guesses on the right, and a card in the middle while
// someone picks a word or the word is revealed) and the results with the gallery of drawings.
// Works on the host's game (through viewOf) and on a remote screen's copy.
import { COLORS, playerNumber } from "../../sim/constants.js";
import { escapeHtml } from "../../ui.js";
import { LEVEL_FACTOR } from "./constants.js";
import { thumbnail } from "./render/paper.js";

const colorOf = (p) => COLORS[p.color % COLORS.length];
const numDot = (p) => `<i class="dot num" style="background:${colorOf(p)}" aria-hidden="true">${playerNumber(p.color)}</i>`;
const LEVEL_NAMES = { easy: "Easy", medium: "Medium", hard: "Hard" };

export function playerCards(game) {
  return [...game.players.values()].map((p) => ({
    pid: p.pid, name: p.name, kind: p.kind ?? "phone",
    connected: p.connected !== false, ready: !!p.ready, color: colorOf(p), num: playerNumber(p.color), icon: () => pencilIcon(colorOf(p)),
  }));
}

// Everyone, best first (on a remote screen the copy has scores but not the host's helpers).
function ranked(game) {
  return [...game.players.values()].filter((p) => !p.watching && (p.score > 0 || game.order?.includes(p.pid)))
    .sort((a, b) => b.score - a.score || (game.order?.indexOf(a.pid) ?? 0) - (game.order?.indexOf(b.pid) ?? 0));
}

// Called every frame, so it builds its parts once and then only touches what changed.
export function renderHud(el, game) {
  const on = game.phase === "pick" || game.phase === "draw" || game.phase === "reveal";
  if (!on) { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  if (el.dataset.skel !== "scribble") {
    el.dataset.skel = "scribble";
    el.innerHTML = `<div class="scr-left"></div><div class="scr-top"></div><div class="scr-clock" role="timer"><svg viewBox="0 0 44 44" aria-hidden="true"><circle cx="22" cy="22" r="19"/><circle class="arc" cx="22" cy="22" r="19" pathLength="100"/></svg><span></span></div>
      <section class="scr-feed" aria-label="Guesses"><h2>Guesses</h2><ol aria-live="polite"></ol></section><div class="scr-card"></div>`;
    el.feedIds = new Set();
  }
  set(el.querySelector(".scr-left"), boardHtml(game));
  set(el.querySelector(".scr-top"), topHtml(game));
  set(el.querySelector(".scr-card"), cardHtml(game));
  clock(el.querySelector(".scr-clock"), game);
  feed(el, game);
}

function set(part, html) {
  if (part.dataset.html !== html) { part.innerHTML = html; part.dataset.html = html; }
  part.classList.toggle("empty", !html);
}

function boardHtml(game) {
  const round = game.round ?? { n: 1, of: 1 };
  const rows = ranked(game).map((p) => {
    const drawing = p.pid === game.drawer && game.phase !== "reveal";
    const tag = drawing ? `<span class="tag pen" aria-label="drawing">✎</span>`
      : p.got || (game.phase === "reveal" && p.points) ? `<span class="tag got">+${p.points}</span>` : "";
    const away = p.connected === false ? ` <small class="away">away</small>` : "";
    return `<li class="${drawing ? "drawing" : ""}${p.got ? " got" : ""}" style="--c:${colorOf(p)}">${numDot(p)}<span class="nm">${escapeHtml(p.name)}${away}</span>${tag}<b class="pts">${p.score}</b></li>`;
  }).join("");
  return `<div class="scr-round">Round ${round.n}<small> of ${round.of}</small></div><ol class="scr-board">${rows}</ol>`;
}

// The word as tiles: hidden letters blank, hints filled in, spaces as gaps. Its level beside it.
function topHtml(game) {
  if (game.phase === "reveal" && game.revealed) {
    return `<div class="scr-word" aria-label="The word was ${escapeHtml(game.revealed)}">${escapeHtml(game.revealed)}</div>${revealHtml(game)}`;
  }
  if (game.phase !== "draw" || !game.hint?.length) return "";
  const letters = game.hint.filter((h) => h !== " " && h !== "-").length;
  const tiles = game.hint.map((h) => (h === " " ? `<span class="gap"></span>` : h === "-" ? `<span class="dash">-</span>` : `<span class="tile${h ? " shown" : ""}">${escapeHtml(h)}</span>`)).join("");
  const level = game.level ? `<span class="scr-level ${game.level}">${LEVEL_NAMES[game.level]} ×${LEVEL_FACTOR[game.level]}</span>` : "";
  return `<div class="scr-hint" role="img" aria-label="The word: ${letters} letters">${tiles}</div><div class="scr-count">${letters} letters ${level}</div>`;
}

// While someone picks a word: a card in the middle of the blank paper.
function cardHtml(game) {
  const drawer = game.players.get(game.drawer);
  if (game.phase === "pick" && drawer) {
    return `<div class="scr-pick" style="--c:${colorOf(drawer)}">${numDot(drawer)}<b>${escapeHtml(drawer.name)}</b> is choosing a word…<i class="scr-pencil" aria-hidden="true"></i></div>`;
  }
  return "";
}

// Under the revealed word (not over the drawing, which everyone wants to see now): who got it and
// what the artist scored.
function revealHtml(game) {
  const got = ranked(game).filter((p) => p.got).sort((a, b) => b.points - a.points);
  const who = got.length
    ? got.map((p) => `<li style="--c:${colorOf(p)}">${numDot(p)}${escapeHtml(p.name)} <b>+${p.points}</b></li>`).join("")
    : `<li class="none">Nobody got it this time</li>`;
  const d = game.players.get(game.drawer);
  const artist = d && d.points ? `<li class="artist">${numDot(d)}${escapeHtml(d.name)} drew it <b>+${d.points}</b></li>` : "";
  return `<ul class="scr-who">${who}${artist}</ul>`;
}

function clock(el, game) {
  const total = game.settings?.time ?? 0;
  const on = game.phase === "draw" && total > 0;
  el.classList.toggle("hidden", !on);
  if (!on) return;
  const left = Math.max(0, total - game.timer);
  const secs = String(Math.ceil(left));
  const span = el.lastElementChild;
  if (span.textContent !== secs) span.textContent = secs;
  el.style.setProperty("--left", (left / total).toFixed(4));
  el.classList.toggle("hurry", left <= 10);
}

// New guesses slide in at the bottom; the list keeps the last few.
function feed(el, game) {
  const list = el.querySelector(".scr-feed ol");
  const items = game.feed ?? [];
  const keep = new Set(items.map((f) => f.id));
  for (const li of [...list.children]) if (!keep.has(Number(li.dataset.id))) li.remove();
  for (const f of items) {
    if (el.feedIds.has(f.id)) continue; // shown already (or already scrolled away)
    el.feedIds.add(f.id);
    const p = game.players.get(f.pid);
    const li = document.createElement("li");
    li.dataset.id = f.id;
    li.className = f.kind;
    const name = p ? `${numDot(p)}<b>${escapeHtml(p.name)}</b>` : "<b>Someone</b>";
    li.innerHTML = f.kind === "right" ? `${name} got it! <span class="pts">+${f.points}</span>`
      : f.kind === "close" ? `${name} is close!`
      : f.kind === "gone" ? `${name} left`
      : `${name} <span class="text">${escapeHtml(f.text ?? "")}</span>`;
    list.append(li);
  }
  while (list.children.length > 9) list.firstElementChild.remove();
}

// The results: a podium for the top three, everyone's points, then every drawing of the game.
export function renderResults(el, game) {
  const order = ranked(game);
  const podium = [1, 0, 2].filter((i) => order[i]).map((i) => {
    const p = order[i];
    return `<div class="step p${i + 1}" style="--c:${colorOf(p)}"><img alt="" class="pencil-icon" data-color="${colorOf(p)}">
      <span class="who">${escapeHtml(p.name)}</span><div class="block"><span>${i + 1}</span><small>${p.score}</small></div></div>`;
  }).join("");
  const gallery = (game.gallery ?? []).map((d, i) => {
    const p = game.players.get(d.pid);
    return `<figure style="--c:${p ? colorOf(p) : "#888"}"><img alt="${escapeHtml(p?.name ?? "Someone")}'s drawing of ${escapeHtml(d.word)}" data-art="${i}">
      <figcaption><b>${escapeHtml(d.word)}</b> by ${escapeHtml(p?.name ?? "someone")} · ${d.got} of ${d.of} got it</figcaption></figure>`;
  }).join("");
  const key = `${order.map((p) => `${p.pid}:${p.score}`).join()}|${(game.gallery ?? []).length}`;
  if (el.dataset.key === key) return;
  el.dataset.key = key;
  el.innerHTML = `
    <div class="podium" aria-hidden="true">${podium}</div>
    <ol class="results-list">${order.map((p, i) => `<li><span class="place">${i + 1}</span>${numDot(p)}<span class="who">${escapeHtml(p.name)}</span><span class="time">${p.score} points</span></li>`).join("")}</ol>
    ${gallery ? `<section class="scr-gallery" aria-label="The gallery"><h3>The gallery</h3><div class="frames">${gallery}</div></section>` : ""}`;
  for (const img of el.querySelectorAll("img[data-color]")) pencilIcon(img.dataset.color).then((url) => { img.src = url; });
  // The drawings, one a frame so a big gallery doesn't stall the page.
  const arts = [...el.querySelectorAll("img[data-art]")];
  const next = () => {
    const img = arts.shift();
    if (!img) return;
    const d = game.gallery[Number(img.dataset.art)];
    if (d) img.src = thumbnail(d.ops);
    requestAnimationFrame(next);
  };
  requestAnimationFrame(next);
}

// A felt-tip pen in a player's colour, for the podium and the player cards.
const icons = new Map();
export function pencilIcon(color) {
  if (icons.has(color)) return icons.get(color);
  const c = document.createElement("canvas");
  c.width = c.height = 112;
  const g = c.getContext("2d");
  g.translate(56, 56);
  g.rotate(Math.PI / 4);
  g.fillStyle = "#2a2a30";
  g.beginPath();
  g.moveTo(0, 50);
  g.lineTo(9, 30);
  g.lineTo(-9, 30);
  g.closePath();
  g.fill();
  g.fillStyle = color;
  g.beginPath();
  g.roundRect(-12, -34, 24, 66, 7);
  g.fill();
  g.fillStyle = "rgba(255, 255, 255, 0.3)";
  g.fillRect(-8, -30, 6, 58);
  g.fillStyle = "#1d1d24";
  g.beginPath();
  g.roundRect(-13, -52, 26, 24, 8);
  g.fill();
  const url = Promise.resolve(c.toDataURL("image/png"));
  icons.set(color, url);
  return url;
}
