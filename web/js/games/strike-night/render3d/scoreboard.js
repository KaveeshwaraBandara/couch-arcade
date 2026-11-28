// The overhead score monitor's screen: everyone's score sheet like a real bowling centre's, with
// a big animated STRIKE / SPARE when one happens. Drawn on a canvas and shown on the 3D monitor.
import * as THREE from "three";
import { COLORS, playerNumber } from "../../../sim/constants.js";
import { scoreFrames, totalScore } from "../scoring.js";
import { roundRect } from "./textures.js";

const W = 1024, H = 588;
const FONT = "'Bricolage Grotesque', 'Segoe UI', sans-serif";

export class Scoreboard {
  constructor(material) {
    this.c = document.createElement("canvas");
    this.c.width = W;
    this.c.height = H;
    this.g = this.c.getContext("2d");
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    material.map = this.tex;
    material.needsUpdate = true;
    this.key = "";
    this.show = null; // { text, color, t } a big animated word
    this.fps = 0;
  }

  // The big word starts after `delay` seconds (when the camera has cut to the monitor).
  celebrate(text, color, delay = 0) {
    this.show = { text, color, t: -delay };
  }

  update(game, dt) {
    if (this.show) {
      this.show.t += dt;
      if (this.show.t > 2.2) { this.show = null; this.key = ""; }
    }
    // Redraw only when the sheet changes, or about 30 times a second during a celebration.
    this.fps += dt;
    const key = `${game.rev}|${game.turn}|${game.turnFrame}|${game.phase}|${game.players?.size}`;
    if (!this.show && key === this.key) return;
    if (this.show && this.fps < 1 / 30) return;
    this.fps = 0;
    this.key = key;
    this.draw(game);
    this.tex.needsUpdate = true;
  }

  draw(game) {
    const g = this.g;
    const bg = g.createLinearGradient(0, 0, 0, H);
    bg.addColorStop(0, "#14093a");
    bg.addColorStop(1, "#070420");
    g.fillStyle = bg;
    g.fillRect(0, 0, W, H);
    if (this.show?.t >= 0) return this.drawCelebration(g);
    g.fillStyle = "#ff3fa4";
    g.font = `800 34px ${FONT}`;
    g.textBaseline = "middle";
    g.textAlign = "left";
    g.fillText("LANE 07", 28, 36);
    g.textAlign = "right";
    g.fillStyle = "#c9c2ff";
    g.font = `600 26px ${FONT}`;
    const frames = game.settings?.frames ?? 10;
    g.fillText(game.phase === "lobby" ? "Waiting for bowlers" : game.phase === "results" ? "Final scores" : `Frame ${game.turnFrame} of ${frames}`, W - 28, 36);

    const order = (game.order?.length ? game.order : [...(game.players?.keys() ?? [])]).map((pid) => game.players.get(pid)).filter(Boolean).slice(0, 6);
    if (!order.length) {
      g.textAlign = "center";
      g.fillStyle = "#ffffff";
      g.font = `800 64px ${FONT}`;
      g.fillText("STRIKE NIGHT", W / 2, H / 2 - 20);
      g.font = `600 28px ${FONT}`;
      g.fillStyle = "#9ad8ff";
      g.fillText("Scan the code on the big screen to bowl", W / 2, H / 2 + 40);
      return;
    }
    const top = 72, rowH = Math.min(82, (H - top - 16) / order.length);
    const nameW = 190, totW = 92, cellW = (W - 32 - nameW - totW) / frames;
    order.forEach((p, i) => {
      const y = top + i * rowH;
      const now = game.order?.[game.turn] === p.pid && game.phase !== "results" && game.phase !== "lobby";
      const color = COLORS[p.color % COLORS.length];
      g.fillStyle = now ? "rgba(255,255,255,0.12)" : "rgba(255,255,255,0.04)";
      roundRect(g, 16, y + 4, W - 32, rowH - 8, 10);
      g.fill();
      if (now) { g.strokeStyle = color; g.lineWidth = 3; g.stroke(); }
      // Name with the player's number in a colour dot.
      g.fillStyle = color;
      g.beginPath();
      g.arc(42, y + rowH / 2, 15, 0, Math.PI * 2);
      g.fill();
      g.fillStyle = "#0b0a1a";
      g.textAlign = "center";
      g.font = `800 18px ${FONT}`;
      g.fillText(String(playerNumber(p.color)), 42, y + rowH / 2 + 1);
      g.fillStyle = "#ffffff";
      g.textAlign = "left";
      g.font = `700 26px ${FONT}`;
      g.fillText(p.name.slice(0, 10), 66, y + rowH / 2);
      // Frames: the balls on top, the running total below.
      const sheet = scoreFrames(p.rolls ?? [], frames);
      for (let f = 0; f < frames; f++) {
        const x = 16 + nameW + f * cellW;
        g.strokeStyle = "rgba(255,255,255,0.18)";
        g.lineWidth = 1.5;
        g.strokeRect(x, y + 8, cellW, rowH - 16);
        const fr = sheet[f];
        if (!fr) continue;
        g.textAlign = "center";
        g.font = `700 ${Math.round(rowH * 0.26)}px ${FONT}`;
        fr.marks.forEach((m, k) => {
          g.fillStyle = m === "X" ? "#ffe14a" : m === "/" ? "#3ff0ff" : "#ffffff";
          g.fillText(m, x + cellW * (0.3 + k * 0.35) * (fr.marks.length > 2 ? 0.85 : 1), y + rowH * 0.34);
        });
        if (fr.total !== null) {
          g.fillStyle = "#c9c2ff";
          g.font = `600 ${Math.round(rowH * 0.24)}px ${FONT}`;
          g.fillText(String(fr.total), x + cellW / 2, y + rowH * 0.7);
        }
      }
      g.textAlign = "center";
      g.fillStyle = "#ffffff";
      g.font = `800 ${Math.round(rowH * 0.38)}px ${FONT}`;
      g.fillText(String(totalScore(p.rolls ?? [], frames)), W - 16 - totW / 2, y + rowH / 2 + 2);
    });
  }

  // STRIKE! / SPARE! bursting out of a starburst in the bowler's colour.
  drawCelebration(g) {
    const { text, color, t } = this.show;
    const k = Math.min(1, t / 0.35);
    const pop = 1 + Math.sin(Math.min(1, t / 0.5) * Math.PI) * 0.15;
    g.save();
    g.translate(W / 2, H / 2);
    g.rotate(t * 0.6);
    for (let i = 0; i < 16; i++) {
      g.rotate((Math.PI * 2) / 16);
      g.fillStyle = i % 2 ? color : "#ffffff";
      g.globalAlpha = 0.25 * k;
      g.beginPath();
      g.moveTo(0, 0);
      g.lineTo(-60, -W);
      g.lineTo(60, -W);
      g.closePath();
      g.fill();
    }
    g.restore();
    g.globalAlpha = 1;
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = `800 ${Math.round(150 * k * pop)}px ${FONT}`;
    g.lineWidth = 12;
    g.strokeStyle = color;
    g.strokeText(text, W / 2, H / 2);
    g.fillStyle = "#ffffff";
    g.fillText(text, W / 2, H / 2);
  }

  dispose() {
    this.tex.dispose();
  }
}
