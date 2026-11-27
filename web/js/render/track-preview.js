// A tiny map of a track as an SVG string, for the track picker on the host and the phones.
import { WORLD_W, WORLD_H } from "../sim/constants.js";

export function trackPreviewSvg(track, width = 160) {
  const height = Math.round((width * WORLD_H) / WORLD_W);
  const step = Math.max(1, Math.floor(track.n / 90)); // ~90 points is plenty for a thumbnail
  const pts = track.points.filter((_, i) => i % step === 0).map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(" ");
  const [sx, sy] = track.points[0];
  const road = Math.round(track.halfWidth * 2);
  let bridge = "";
  if (track.bridge) {
    const b = track.points.slice(track.bridge.from, track.bridge.to + 1).map(([x, y]) => `${Math.round(x)},${Math.round(y)}`).join(" ");
    bridge = `<polyline points="${b}" fill="none" stroke="#59636b" stroke-width="${road + 40}"/><polyline points="${b}" fill="none" stroke="#c9d3d8" stroke-width="${road}"/>`;
  }
  return `<svg viewBox="0 0 ${WORLD_W} ${WORLD_H}" width="${width}" height="${height}" aria-hidden="true">
    <rect width="${WORLD_W}" height="${WORLD_H}" rx="60" fill="${track.theme.background ?? "#173d29"}"/>
    <polygon points="${pts}" fill="none" stroke="#c9d3d8" stroke-width="${road}" stroke-linejoin="round"/>
    ${bridge}
    <circle cx="${Math.round(sx)}" cy="${Math.round(sy)}" r="40" fill="#ffb347"/>
  </svg>`;
}
