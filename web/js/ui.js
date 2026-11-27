// Pieces of screen UI shared by the host page and the remote screen page.
import qrcode from "qrcode-generator";
import { COLORS, LAPS, standings, formatTime } from "./sim/index.js";
import { carIcon, carModel } from "./render/car-colors.js";

export const $ = (sel) => document.querySelector(sel);

export function escapeHtml(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
}

// Draws a QR code for `text` into `el` as a crisp, scalable SVG.
export function renderQr(el, text) {
  const qr = qrcode(0, "M"); // 0 = pick the smallest QR size that fits
  qr.addData(text);
  qr.make();
  el.innerHTML = qr.createSvgTag({ cellSize: 4, margin: 0, scalable: true });
}

// The join link phones open: play.html?room=CODE, next to the current page.
export function controllerLink(room) {
  const u = new URL("play.html", location.href);
  u.search = "";
  u.searchParams.set("room", room);
  return u;
}

export function screenLink(room) {
  const u = new URL("screen.html", location.href);
  u.search = "";
  u.searchParams.set("room", room);
  return u;
}

// Phone, keyboard or bot. Remote screens only get the pid, which starts with "kb" or "bot" for those.
const carKind = (c) => c.kind ?? (c.pid.startsWith("kb") ? "keys" : c.pid.startsWith("bot") ? "bot" : "phone");

// Player cards: their car in their colour, their name, and whether they're ready.
export function renderPlayers(el, race) {
  const cars = [...race.cars.values()];
  if (!cars.length) {
    el.innerHTML = `<li class="empty">Nobody yet. Scan the code with a phone to join.</li>`;
    return;
  }
  const seen = new Set((el.dataset.pids || "").split(",")); // only newcomers get the pop-in
  el.dataset.pids = cars.map((c) => c.pid).join(",");
  el.innerHTML = cars
    .map((c) => {
      const color = COLORS[c.color % COLORS.length];
      const kind = carKind(c);
      const state = c.connected === false ? "away" : kind !== "phone" ? kind : c.ready ? "ready" : "picking";
      const label = { away: "Reconnecting…", keys: "Keyboard", bot: "CPU", ready: "Ready", picking: "Choosing…" }[state];
      return `<li class="player ${state}${seen.has(c.pid) ? "" : " new"}" style="--c:${color}">
        <img alt="" data-model="${carModel(c)}" data-color="${color}">
        <span class="who">${escapeHtml(c.name)}</span>
        <span class="meta"><span class="badge">${label}</span>${Number.isFinite(c.ping) && kind === "phone" ? `<span class="ping" title="Round trip to this phone">${Math.round(c.ping)} ms</span>` : ""}</span>
      </li>`;
    })
    .join("");
  for (const img of el.querySelectorAll("img")) {
    carIcon(Number(img.dataset.model), img.dataset.color).then((url) => { img.src = url; }).catch(() => {});
  }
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
    return `<div class="line"><span>${i + 1}</span><i class="dot" style="background:${COLORS[c.color % COLORS.length]}"></i><span>${escapeHtml(c.name)}</span><span class="lap">${lap}</span></div>`;
  });
  return `<div class="timer">${formatTime(race.time)}</div>${rows.join("")}`;
}

export function renderResults(el, listEl, race) {
  if (race.phase !== "results") { el.classList.add("hidden"); return; }
  el.classList.remove("hidden");
  renderPodium(el.querySelector(".podium"), standings(race).slice(0, 3));
  listEl.innerHTML = standings(race)
    .map((c, i) => {
      const time = c.finished ? formatTime(c.finishTime) : "DNF";
      const laps = (c.lapTimes ?? []).map((t) => (t === c.bestLap ? `<b>${formatTime(t)}</b>` : formatTime(t))).join(" · ");
      const detail = laps ? `<span class="laps" title="Each lap; the fastest is in bold">${laps}</span>` : "";
      return `<li><span class="place">${i + 1}</span><i class="dot" style="background:${COLORS[c.color % COLORS.length]}"></i><span class="who">${escapeHtml(c.name)}${detail}</span><span class="time">${time}</span></li>`;
    })
    .join("");
  const rec = el.querySelector(".record");
  if (rec) {
    const r = race.record;
    rec.innerHTML = r
      ? `${r.isNew ? `<span class="new-record">New record!</span> ` : ""}Best lap on ${escapeHtml(race.track.name)}: <b>${formatTime(r.time)}</b> by ${escapeHtml(r.name)}`
      : "";
  }
}

// Shows a message that the page can't work, on top of everything.
export function showFatal(message, err) {
  if (err) console.warn(err);
  let el = document.getElementById("fatal");
  if (!el) {
    el = document.createElement("div");
    el.id = "fatal";
    el.className = "fatal";
    el.setAttribute("role", "alert");
    document.body.append(el);
  }
  el.textContent = message;
}

// The top three on steps of 2nd, 1st, 3rd, each with their car.
function renderPodium(el, top) {
  if (!el) return;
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

export function setStatus(el, state, rtt = null) {
  let text = { open: "online", connecting: "connecting…", closed: "offline, retrying" }[state] || state;
  if (state === "open" && rtt !== null) text += ` · ${Math.round(rtt)} ms`;
  el.textContent = text;
  el.className = `status-pill ${state === "open" ? "ok" : state === "closed" ? "bad" : ""}`;
}
