// A small saucer picture in a player's colour, for player cards and the podium.
const cache = new Map();

export function saucerIcon(hex) {
  if (!cache.has(hex)) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    // The glow underneath, the bumper ring, then the glass dome on top.
    const glow = g.createRadialGradient(32, 44, 2, 32, 44, 28);
    glow.addColorStop(0, hex);
    glow.addColorStop(1, "rgba(0,0,0,0)");
    g.fillStyle = glow;
    g.fillRect(0, 20, 64, 44);
    const ring = g.createLinearGradient(0, 30, 0, 48);
    ring.addColorStop(0, "#ffffff");
    ring.addColorStop(0.25, hex);
    ring.addColorStop(1, "#1a1030");
    g.fillStyle = ring;
    g.beginPath();
    g.ellipse(32, 39, 29, 11, 0, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1b2036";
    g.beginPath();
    g.ellipse(32, 36, 21, 7, 0, 0, Math.PI * 2);
    g.fill();
    const dome = g.createRadialGradient(27, 22, 2, 32, 30, 16);
    dome.addColorStop(0, "rgba(255,255,255,0.95)");
    dome.addColorStop(0.35, "rgba(150,220,255,0.7)");
    dome.addColorStop(1, "rgba(40,70,120,0.85)");
    g.fillStyle = dome;
    g.beginPath();
    g.ellipse(32, 34, 13, 13, 0, Math.PI, 0);
    g.fill();
    cache.set(hex, Promise.resolve(c.toDataURL()));
  }
  return cache.get(hex);
}
