// Pieces of screen UI shared by the host page and the remote screen page (for any game).
import qrcode from "qrcode-generator";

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

// Player cards: an icon in their colour, their name, whether they're ready, and their ping.
// players: [{ pid, name, kind: "phone" | "keys" | "bot", connected, ready, ping, color, icon }]
// where icon() returns a promise of a picture URL (each game draws its own).
export function renderPlayers(el, players) {
  if (!players.length) {
    el.innerHTML = `<li class="empty">Nobody yet. Scan the code with a phone to join.</li>`;
    el.dataset.pids = "";
    return;
  }
  const seen = new Set((el.dataset.pids || "").split(",")); // only newcomers get the pop-in
  el.dataset.pids = players.map((p) => p.pid).join(",");
  el.innerHTML = players
    .map((p) => {
      const state = !p.connected ? "away" : p.kind !== "phone" ? p.kind : p.ready ? "ready" : "picking";
      const label = { away: "Reconnecting…", keys: "Keyboard", bot: "CPU", ready: "Ready", picking: "Choosing…" }[state];
      return `<li class="player ${state}${seen.has(p.pid) ? "" : " new"}" style="--c:${p.color}">
        <img alt="" data-pid="${escapeHtml(p.pid)}">
        <span class="who">${p.num ? `<i class="num" aria-label="Player ${p.num}">${p.num}</i> ` : ""}${escapeHtml(p.name)}</span>
        <span class="meta"><span class="badge">${label}</span>${Number.isFinite(p.ping) && p.kind === "phone" ? `<span class="ping" title="Round trip to this phone">${Math.round(p.ping)} ms</span>` : ""}</span>
      </li>`;
    })
    .join("");
  const imgs = el.querySelectorAll("img");
  players.forEach((p, i) => p.icon?.().then((url) => { imgs[i].src = url; }).catch(() => {}));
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

// A problem the page can recover from (the relay is unreachable, the host dropped out): a banner
// at the top until hideProblem(). `link` adds a button-like link, e.g. to start a new room.
export function showProblem(message, link) {
  let el = document.getElementById("problem");
  if (!el) {
    el = document.createElement("div");
    el.id = "problem";
    el.className = "problem";
    el.setAttribute("role", "alert");
    document.body.append(el);
  }
  el.replaceChildren(message);
  if (link) {
    const a = document.createElement("a");
    a.href = link.href;
    a.textContent = link.text;
    el.append(" ", a);
  }
  el.hidden = false;
}

export function hideProblem() {
  const el = document.getElementById("problem");
  if (el) el.hidden = true;
}

// Calls onDown() if the connection hasn't been open for `ms`, and onUp() once it opens again.
// Short blips (a reconnect that works straight away) don't count.
export function watchConnection(onDown, onUp, ms = 6000) {
  let timer = 0;
  let down = false;
  return (state) => {
    if (state === "open") {
      clearTimeout(timer);
      timer = 0;
      if (down) { down = false; onUp(); }
    } else if (!timer && !down) {
      timer = setTimeout(() => { timer = 0; down = true; onDown(); }, ms);
    }
  };
}

export function setStatus(el, state, rtt = null) {
  let text = { open: "online", connecting: "connecting…", closed: "offline, retrying" }[state] || state;
  if (state === "open" && rtt !== null) text += ` · ${Math.round(rtt)} ms`;
  el.textContent = text;
  el.className = `status-pill ${state === "open" ? "ok" : state === "closed" ? "bad" : ""}`;
}
