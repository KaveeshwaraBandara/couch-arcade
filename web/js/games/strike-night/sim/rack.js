// The ten pins in their triangle, numbered the usual way (seen from the bowler):
//
//        7   8   9   10        back row
//          4   5   6
//            2   3
//              1               head pin, nearest the bowler
import { HEAD_PIN_Z, PIN_SPACING } from "../constants.js";

const ROW_GAP = PIN_SPACING * Math.sin(Math.PI / 3); // rows of an equilateral triangle

// [x, z] of each pin's spot, index 0 = pin 1.
export const PIN_SPOTS = [
  [0, 0],
  [-0.5, 1], [0.5, 1],
  [-1, 2], [0, 2], [1, 2],
  [-1.5, 3], [-0.5, 3], [0.5, 3], [1.5, 3],
].map(([col, row]) => [col * PIN_SPACING, HEAD_PIN_Z + row * ROW_GAP]);

// A pin: where its base is (cm), which way it's turned (a quaternion), and whether it counts as up.
//   state  "up" (standing) | "down" (knocked over, or off the deck) | "gone" (cleared away)
//   hit    it has been knocked this ball (for sounds and the phone's buzz)
export function freshRack() {
  return PIN_SPOTS.map(([x, z], i) => ({ n: i + 1, x, y: 0, z, q: [0, 0, 0, 1], state: "up", hit: false }));
}

export const standingPins = (pins) => pins.filter((p) => p.state === "up");

// Clears the deck between balls: everything knocked down is swept away; standing pins stay
// where they are, upright (the pinsetter lifts them and sets them back down where it found them).
export function sweep(pins) {
  for (const p of pins) {
    if (p.state !== "up") p.state = "gone";
    p.y = 0;
    p.q = [0, 0, 0, 1];
    p.hit = false;
  }
}
