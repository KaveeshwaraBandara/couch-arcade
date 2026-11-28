// A small golf ball picture in a player's colour (dimples and all), for player cards and the podium.
const cache = new Map();

export function golfBallIcon(hex) {
  if (!cache.has(hex)) {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d");
    // A soft shadow, the ball shaded from the top left, then rows of dimples.
    g.fillStyle = "rgba(0,0,0,0.28)";
    g.beginPath();
    g.ellipse(34, 56, 20, 5, 0, 0, Math.PI * 2);
    g.fill();
    const body = g.createRadialGradient(24, 20, 3, 32, 32, 26);
    body.addColorStop(0, "#ffffff");
    body.addColorStop(0.45, hex);
    body.addColorStop(1, "#141826");
    g.fillStyle = body;
    g.beginPath();
    g.arc(32, 31, 24, 0, Math.PI * 2);
    g.fill();
    g.save();
    g.clip();
    for (let y = 11; y < 56; y += 6) {
      for (let x = 10 + ((y / 6) % 2) * 3; x < 56; x += 6) {
        const d = Math.hypot(x - 32, y - 31) / 24;
        if (d > 0.95) continue;
        g.fillStyle = `rgba(0,0,0,${0.08 + d * 0.12})`;
        g.beginPath();
        g.arc(x, y, 1.6 * (1 - d * 0.4), 0, Math.PI * 2);
        g.fill();
      }
    }
    g.restore();
    cache.set(hex, Promise.resolve(c.toDataURL()));
  }
  return cache.get(hex);
}
