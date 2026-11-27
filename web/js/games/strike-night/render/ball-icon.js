// A small bowling-ball picture in a player's colour, for player cards and the podium.
const cache = new Map();

export function ballIcon(hex) {
  if (!cache.has(hex)) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    const fill = g.createRadialGradient(22, 20, 4, 32, 32, 30);
    fill.addColorStop(0, "#ffffff");
    fill.addColorStop(0.3, hex);
    fill.addColorStop(1, "#140d33");
    g.fillStyle = fill;
    g.beginPath();
    g.arc(32, 32, 29, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "rgba(10, 6, 30, 0.75)";
    for (const [x, y, r] of [[27, 27, 3.5], [37, 25, 3.5], [32, 39, 4.5]]) {
      g.beginPath();
      g.arc(x, y, r, 0, Math.PI * 2);
      g.fill();
    }
    cache.set(hex, Promise.resolve(c.toDataURL()));
  }
  return cache.get(hex);
}
