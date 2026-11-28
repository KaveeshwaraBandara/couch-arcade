// A felt-tip drawing of a lighthouse for the README's Scribble Rush pictures and GIF, as the
// strokes and paint-bucket taps a person would make on the phone (paper units, 1000 × 625).
// The lines wobble a little, the way a finger does, from a fixed seed so every run draws the same.
//
//   lighthouse() → [{ ink, size, pts: [[x, y], …] } | { ink, fill: [x, y] }, …]
//   inkMessages(actions) → the ink messages a phone would send for them, in order (for drawing
//                          straight on the host from a test or the GIF)
import { InkOutbox } from "../web/js/controller/ink-outbox.js";

const BLACK = 0, GREY = 1, RED = 2, ORANGE = 3, YELLOW = 4, SKY = 7, BLUE = 8, BROWN = 11;

export function lighthouse() {
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  // A hand-drawn line through the corners: points every ~6 units, nudged a little either way.
  const hand = (corners, wobble = 1.2) => {
    const out = [corners[0]];
    for (let i = 1; i < corners.length; i++) {
      const [x0, y0] = corners[i - 1], [x1, y1] = corners[i];
      const n = Math.max(1, Math.round(Math.hypot(x1 - x0, y1 - y0) / 6));
      for (let k = 1; k <= n; k++) {
        const t = k / n, end = k === n;
        out.push([x0 + (x1 - x0) * t + (end ? 0 : (rnd() - 0.5) * wobble * 2), y0 + (y1 - y0) * t + (end ? 0 : (rnd() - 0.5) * wobble * 2)]);
      }
    }
    return out.map(([x, y]) => [Math.round(Math.max(0, Math.min(1000, x))), Math.round(Math.max(0, Math.min(625, y)))]);
  };
  const wave = (x0, x1, y, amp, len) => {
    const pts = [];
    for (let x = x0; x <= x1; x += 6) pts.push([x, y + Math.sin((x / len) * Math.PI * 2) * amp]);
    pts.push([x1, y + Math.sin((x1 / len) * Math.PI * 2) * amp]);
    return hand(pts, 0.6);
  };
  const circle = (cx, cy, r) => hand(Array.from({ length: 41 }, (_, i) => [cx + Math.cos((i / 40) * Math.PI * 2) * r, cy + Math.sin((i / 40) * Math.PI * 2) * r]), 0.8);
  // The tower's sides lean in: x of its left and right edge at height y.
  const left = (y) => 430 + ((425 - y) * 25) / 225, right = (y) => 570 - ((425 - y) * 25) / 225;
  const line = (ink, size, corners, wobble) => ({ ink, size, pts: hand(corners, wobble) });

  return [
    // The rock, then the sea on either side of it.
    line(BLACK, 1, [[318, 482], [345, 445], [395, 428], [470, 420], [545, 423], [612, 431], [662, 448], [692, 482], [318, 482]]),
    { ink: BLACK, size: 1, pts: wave(0, 335, 462, 7, 110) },
    { ink: BLACK, size: 1, pts: wave(676, 1000, 462, 7, 110) },
    // The tower, its stripes, the lantern room and its roof.
    line(BLACK, 1, [[430, 425], [455, 200], [545, 200], [570, 425], [430, 425]], 0.9),
    ...[370, 315, 260].map((y) => line(BLACK, 1, [[left(y) - 4, y], [right(y) + 4, y]], 0.8)),
    line(BLACK, 1, [[463, 202], [463, 150], [537, 150], [537, 202]], 0.8),
    line(BLACK, 0, [[487, 150], [487, 200]], 0.5),
    line(BLACK, 0, [[513, 150], [513, 200]], 0.5),
    line(BLACK, 1, [[450, 152], [500, 108], [550, 152], [450, 152]], 0.8),
    line(BLACK, 2, [[500, 98], [501, 99]], 0),
    // The door.
    line(BLACK, 1, [[484, 425], [484, 392], [490, 382], [500, 379], [510, 382], [516, 392], [516, 425]], 0.6),
    // Colour it in.
    { ink: SKY, fill: [120, 560] },
    { ink: GREY, fill: [380, 460] },
    { ink: RED, fill: [455, 405] }, // the bottom stripe, either side of the door
    { ink: RED, fill: [545, 405] },
    { ink: RED, fill: [500, 287] },
    { ink: BROWN, fill: [500, 405] },
    { ink: YELLOW, fill: [475, 175] },
    { ink: YELLOW, fill: [500, 175] },
    { ink: YELLOW, fill: [525, 175] },
    { ink: RED, fill: [500, 135] },
    // The beams of light.
    line(YELLOW, 1, [[455, 166], [265, 122]], 0.5),
    line(YELLOW, 1, [[455, 186], [265, 232]], 0.5),
    line(YELLOW, 1, [[545, 166], [735, 122]], 0.5),
    line(YELLOW, 1, [[545, 186], [735, 232]], 0.5),
    // The sun, two gulls and the waves.
    { ink: ORANGE, size: 1, pts: circle(868, 104, 46) },
    { ink: YELLOW, fill: [868, 104] },
    ...Array.from({ length: 8 }, (_, i) => {
      const a = (i / 8) * Math.PI * 2 + 0.2;
      return line(ORANGE, 1, [[868 + Math.cos(a) * 62, 104 + Math.sin(a) * 62], [868 + Math.cos(a) * 88, 104 + Math.sin(a) * 88]], 0.4);
    }),
    line(BLACK, 1, [[140, 150], [158, 164], [176, 150]], 0.5),
    line(BLACK, 1, [[196, 112], [212, 124], [228, 112]], 0.5),
    ...[[90, 528], [250, 585], [780, 530], [880, 590], [620, 560]].map(([x, y]) => ({ ink: BLUE, size: 1, pts: wave(x, x + 70, y, 6, 35) })),
  ];
}

// The ink messages a phone would send for `actions` (numbered, batched like a phone's).
export function inkMessages(actions) {
  const out = new InkOutbox();
  let id = 0;
  const sent = [];
  const send = () => { for (let m; (m = out.take(Infinity)); out.lastSent = -Infinity) sent.push(m); };
  for (const a of actions) {
    if (a.fill) out.fill(a.fill[0], a.fill[1], a.ink);
    else {
      id++;
      // A finger moving at a steady pace: about six points each tenth of a second, which is how
      // often a phone sends.
      for (let i = 0; i < a.pts.length; i += 6) {
        out.points(id, a.ink, a.size, a.pts.slice(i, i + 6).flat(), i === 0);
        send();
      }
    }
    send();
  }
  return sent;
}
