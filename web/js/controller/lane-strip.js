// The little lane on the bowling controller: drag across it to choose where to bowl from. It shows
// the boards, the arrows, the pins still standing and your ball, with a dotted line to the pins.
// Dragging is relative (slide anywhere on it, the ball follows), so your thumb never hides the ball.
//
//   const strip = createLaneStrip(el, { onAim, onTick, valueText })   valueText(board) for screen readers
//   strip.set(aim)           -1..1, from the big screen at the start of your turn
//   strip.setPins(mask)      which pins are standing (bit 0 = pin 1)
//   strip.setCurve(curve)    -1..1: bends the dotted line (buttons mode, where you pick the hook)
//   strip.setEnabled(on)
import { AIM_RANGE, LANE_HALF, GUTTER_WIDTH, PIN_SPACING } from "../games/strike-night/constants.js";

const BOARD = (LANE_HALF * 2) / 39; // a lane is 39 boards wide
const HALF = LANE_HALF + GUTTER_WIDTH; // the picture's half width, in cm
const LEN = 330; // the picture's height (the lane is drawn much shorter than it really is)
const FOUL_Y = 300, DOTS_Y = 270, ARROWS_Y = 222, HEAD_Y = 74, PIN_ROW = 15;
const BALL_R = 10.9;
const PIN_COLS = [[0, 0], [-0.5, 1], [0.5, 1], [-1, 2], [0, 2], [1, 2], [-1.5, 3], [-0.5, 3], [0.5, 3], [1.5, 3]];

// Which board the ball is on, counted from the right-hand gutter like bowlers do (centre = 20).
export const boardOf = (aim) => Math.round(20 - (aim * AIM_RANGE) / BOARD);

export function createLaneStrip(el, { onAim, onTick, valueText } = {}) {
  el.innerHTML = picture();
  const svg = el.querySelector("svg");
  const ball = svg.querySelector(".ls-ball");
  const line = svg.querySelector(".ls-line");
  const pins = [...svg.querySelectorAll(".ls-pin")];
  let aim = 0, curve = 0, enabled = false, drag = null;

  function draw() {
    const x = aim * AIM_RANGE;
    ball.setAttribute("cx", x.toFixed(2));
    // The dotted line from the ball to the pins, bending the way the ball will hook.
    const endX = Math.max(-LANE_HALF + 6, Math.min(LANE_HALF - 6, x * 0.25 + curve * 34));
    const bendY = HEAD_Y + 40;
    line.setAttribute("d", `M ${x.toFixed(1)} ${FOUL_Y} Q ${(x - curve * 6).toFixed(1)} ${bendY + 60} ${endX.toFixed(1)} ${HEAD_Y - 2}`);
    el.setAttribute("aria-valuenow", String(Math.round(aim * 100)));
    el.setAttribute("aria-valuetext", valueText?.(boardOf(aim)) ?? String(boardOf(aim)));
  }

  function setAim(v, fromUser) {
    const next = Math.max(-1, Math.min(1, v));
    if (next === aim) return;
    const before = boardOf(aim), after = boardOf(next);
    aim = next;
    draw();
    if (!fromUser) return;
    // A tiny tick as the ball crosses each arrow's board (every fifth), like notches.
    if (Math.floor(before / 5) !== Math.floor(after / 5)) onTick?.();
    onAim?.(aim);
  }

  // Relative drag, geared down for fine control: sliding across the whole strip moves the ball
  // from one side of its range to the other (a board is a few pixels of thumb, not one).
  const perPixel = () => 2 / Math.max(60, el.getBoundingClientRect().width);
  el.addEventListener("pointerdown", (e) => {
    if (!enabled) return;
    e.preventDefault();
    try { el.setPointerCapture(e.pointerId); } catch {} // keeps the drag when the thumb slides off
    drag = { id: e.pointerId, x: e.clientX, aim, k: perPixel() };
    el.classList.add("dragging");
  });
  el.addEventListener("pointermove", (e) => {
    if (!drag || e.pointerId !== drag.id) return;
    setAim(drag.aim + (e.clientX - drag.x) * drag.k, true);
  });
  const end = (e) => {
    if (!drag || (e && e.pointerId !== drag.id)) return;
    drag = null;
    el.classList.remove("dragging");
  };
  el.addEventListener("pointerup", end);
  el.addEventListener("pointercancel", end);
  el.addEventListener("lostpointercapture", end);
  // Keyboard (and switch access): one board per press.
  el.addEventListener("keydown", (e) => {
    if (!enabled) return;
    const dir = { ArrowLeft: -1, ArrowRight: 1 }[e.key];
    if (!dir) return;
    e.preventDefault();
    nudge(dir);
  });

  function nudge(dir) {
    if (enabled) setAim(aim + (dir * BOARD) / AIM_RANGE, true);
  }

  draw();
  return {
    get aim() { return aim; },
    set(v) { setAim(v, false); },
    nudge,
    setPins(mask) {
      pins.forEach((p, i) => p.classList.toggle("down", !(mask & (1 << i))));
    },
    setCurve(c) {
      curve = Math.max(-1, Math.min(1, c));
      draw();
    },
    setEnabled(on) {
      enabled = on;
      el.classList.toggle("off", !on);
      el.setAttribute("aria-disabled", String(!on));
      if (!on) end();
    },
  };
}

// Beyond our gutters (seen when the strip is wider than the lane): the capping with its neon edge,
// and the next lane over, dimmed.
const CAP = 16;
function neighbour(side) {
  const capX = side < 0 ? -HALF - CAP : HALF;
  const laneX = side < 0 ? -HALF - CAP - HALF * 2 : HALF + CAP;
  const edge = side * (HALF + 1.5);
  return `<g class="ls-next">
    <rect x="${laneX}" y="0" width="${HALF * 2}" height="${LEN}" />
    <rect class="ls-next-lane" x="${laneX + GUTTER_WIDTH}" y="0" width="${LANE_HALF * 2}" height="${LEN}" />
  </g>
  <rect class="ls-cap" x="${capX}" y="0" width="${CAP}" height="${LEN}" />
  <line class="ls-neon" x1="${edge}" y1="0" x2="${edge}" y2="${LEN}" />`;
}

// The lane, drawn once: gutters, 39 boards, the pin deck and spots, the arrows and dots, the foul
// line. Units are centimetres across and a squashed scale along.
function picture() {
  const boards = [];
  for (let i = 1; i < 39; i++) {
    const x = (-LANE_HALF + i * BOARD).toFixed(2);
    boards.push(`<line x1="${x}" y1="0" x2="${x}" y2="${LEN}" />`);
  }
  // Arrows on boards 5, 10, 15, 20, 25, 30, 35, set in a shallow V; dots on the same boards.
  const arrows = [], dots = [];
  for (let k = -3; k <= 3; k++) {
    const x = k * 5 * BOARD;
    const y = ARROWS_Y - (3 - Math.abs(k)) * 7;
    arrows.push(`<path d="M ${x.toFixed(1)} ${y - 9} l 3.4 11 h -6.8 z" />`);
    dots.push(`<circle cx="${x.toFixed(1)}" cy="${DOTS_Y}" r="1.7" />`);
  }
  const pins = PIN_COLS.map(([c, r], i) => {
    const x = c * PIN_SPACING * 0.95, y = HEAD_Y - r * PIN_ROW;
    return `<g class="ls-pin" data-pin="${i + 1}"><circle class="ls-spot" cx="${x}" cy="${y}" r="3.2" /><circle class="ls-head" cx="${x}" cy="${y}" r="5.6" /></g>`;
  }).join("");
  return `
  <svg viewBox="${-HALF} 0 ${HALF * 2} ${LEN}" preserveAspectRatio="xMidYMid meet" aria-hidden="true" focusable="false">
    <defs>
      <linearGradient id="ls-wood" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#c9a06a" />
        <stop offset="0.3" stop-color="#e5c18a" />
        <stop offset="1" stop-color="#f0d3a0" />
      </linearGradient>
      <linearGradient id="ls-fade" x1="0" y1="0" x2="0" y2="1">
        <stop offset="0" stop-color="#05060c" stop-opacity="0.85" />
        <stop offset="0.18" stop-color="#05060c" stop-opacity="0" />
      </linearGradient>
    </defs>
    ${[-1, 1].map((side) => neighbour(side)).join("")}
    <rect class="ls-gutter" x="${-HALF}" y="0" width="${GUTTER_WIDTH}" height="${LEN}" rx="6" />
    <rect class="ls-gutter" x="${LANE_HALF}" y="0" width="${GUTTER_WIDTH}" height="${LEN}" rx="6" />
    <rect x="${-LANE_HALF}" y="0" width="${LANE_HALF * 2}" height="${LEN}" fill="url(#ls-wood)" />
    <g class="ls-boards">${boards.join("")}</g>
    <rect x="${-LANE_HALF}" y="0" width="${LANE_HALF * 2}" height="${LEN}" fill="url(#ls-fade)" />
    <g class="ls-arrows">${arrows.join("")}</g>
    <g class="ls-dots">${dots.join("")}</g>
    <line class="ls-foul" x1="${-LANE_HALF}" y1="${FOUL_Y}" x2="${LANE_HALF}" y2="${FOUL_Y}" />
    <path class="ls-line" d="" />
    <g class="ls-pins">${pins}</g>
    <circle class="ls-ball" cx="0" cy="${FOUL_Y + BALL_R + 3}" r="${BALL_R}" />
  </svg>`;
}
