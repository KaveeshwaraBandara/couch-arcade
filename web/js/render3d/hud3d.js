// The heads-up display drawn over each view: place, lap, speed, boost charge, drift level and
// item, plus a small map of the track with every car on it.
import { COLORS, LAPS, BOOST_COOLDOWN, playerNumber, standings } from "../sim/index.js";
import { kmh } from "./util.js";
import { escapeHtml } from "../ui.js";

const ITEM_ICON = { shield: "🛡", oil: "🛢", rocket: "🚀", magnet: "🧲" };
const ordinal = (n) => { const s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); };

export class Hud3D {
  constructor(parent) {
    this.root = document.createElement("div");
    this.root.className = "hud3d";
    this.root.setAttribute("aria-hidden", "true"); // the standings list next to it is the readable version
    parent.append(this.root);
    this.views = [];
    this.map = document.createElement("canvas");
    this.map.className = "hud3d-map";
    this.map.width = 220;
    this.map.height = 140;
    this.root.append(this.map);
    this.trackKey = null;
  }

  update(race, views, mapGeo) {
    const racing = race.phase === "countdown" || race.phase === "racing";
    this.root.classList.toggle("hidden", !racing);
    if (!racing) return;
    const order = standings(race);
    while (this.views.length < views.length) {
      const el = document.createElement("div");
      el.className = "hud3d-view";
      el.innerHTML = `<div class="who"></div><div class="place"></div><div class="lap"></div>
        <div class="gauge"><span class="spd">0</span><small>KM/H</small><div class="bar"><i></i></div><div class="drift"></div><div class="item"></div></div>`;
      this.root.append(el);
      this.views.push({ el, last: {} });
    }
    this.views.forEach((v, i) => {
      const view = views[i];
      const car = view && view.pid ? race.cars.get(view.pid) : null;
      v.el.classList.toggle("hidden", !car);
      if (!car) return;
      Object.assign(v.el.style, { left: `${view.x}px`, top: `${view.y}px`, width: `${view.w}px`, height: `${view.h}px` });
      v.el.classList.toggle("small", views.length > 1);
      const set = (sel, html) => { if (v.last[sel] !== html) { v.last[sel] = html; v.el.querySelector(sel).innerHTML = html; } };
      const color = COLORS[car.color % COLORS.length];
      set(".who", `<i style="background:${color}">${playerNumber(car.color)}</i>${escapeHtml(car.name)}`);
      const place = order.indexOf(car) + 1;
      set(".place", `${ordinal(place)}<small>/${order.length}</small>`);
      set(".lap", car.finished ? "FINISHED" : `LAP ${Math.max(1, Math.min(LAPS, car.lap))}/${LAPS}`);
      set(".spd", String(Math.round(kmh(car.v))));
      const charge = car.cooldown == null ? (car.boostLeft > 0 ? 0 : 1) : 1 - car.cooldown / BOOST_COOLDOWN;
      const bar = v.el.querySelector(".bar i");
      bar.style.transform = `scaleX(${Math.max(0, Math.min(1, charge)).toFixed(3)})`;
      bar.classList.toggle("ready", charge >= 1);
      // Drift charge: on the host from the drift time, on remote screens from the snapshot.
      const lvl = !car.drifting ? 0 : car.driftCharge != null ? Math.max(0, car.driftCharge - 1) : Math.min(3, Math.floor(car.driftTime ?? 0));
      set(".drift", car.drifting ? `DRIFT ${"●".repeat(lvl)}${"○".repeat(3 - lvl)}` : "");
      set(".item", car.item ? ITEM_ICON[car.item] ?? "" : "");
    });
    this.drawMap(race, mapGeo);
  }

  drawMap(race, geo) {
    const c = this.map, g = c.getContext("2d");
    const pts = race.track.points;
    if (this.trackKey !== race.track.id) {
      this.trackKey = race.track.id;
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      for (const [x, y] of pts) { minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x); maxY = Math.max(maxY, y); }
      const s = Math.min((c.width - 20) / (maxX - minX), (c.height - 20) / (maxY - minY));
      this.tx = (x) => 10 + (x - minX) * s + (c.width - 20 - (maxX - minX) * s) / 2;
      this.ty = (y) => 10 + (y - minY) * s + (c.height - 20 - (maxY - minY) * s) / 2;
    }
    g.clearRect(0, 0, c.width, c.height);
    g.lineJoin = "round";
    g.beginPath();
    pts.forEach(([x, y], i) => (i ? g.lineTo(this.tx(x), this.ty(y)) : g.moveTo(this.tx(x), this.ty(y))));
    g.closePath();
    g.strokeStyle = "rgba(0,0,0,.55)";
    g.lineWidth = 9;
    g.stroke();
    g.strokeStyle = "rgba(235,240,255,.85)";
    g.lineWidth = 4;
    g.stroke();
    const [sx, sy] = pts[0];
    g.fillStyle = "#fff";
    g.fillRect(this.tx(sx) - 3, this.ty(sy) - 3, 6, 6);
    for (const car of race.cars.values()) {
      g.beginPath();
      g.arc(this.tx(car.x), this.ty(car.y), car.kind === "bot" ? 4 : 5.5, 0, Math.PI * 2);
      g.fillStyle = COLORS[car.color % COLORS.length];
      g.fill();
      g.lineWidth = 1.5;
      g.strokeStyle = "#000";
      g.stroke();
    }
    void geo;
  }

  destroy() {
    this.root.remove();
  }
}
