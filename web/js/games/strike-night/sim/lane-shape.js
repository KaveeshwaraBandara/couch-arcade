// Shapes shared by the physics and the 3D view, so the ball rolls in exactly the gutter you see.
import { LANE_HALF, GUTTER_WIDTH, GUTTER_DEPTH } from "../constants.js";

// The right-hand gutter's cross-section, from the lane's edge to the divider: [x, y] in cm. A
// smooth channel (deepest in the middle); the left gutter is its mirror image.
export function gutterProfile(steps = 14) {
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    pts.push([LANE_HALF + t * GUTTER_WIDTH, -GUTTER_DEPTH * Math.pow(Math.sin(Math.PI * t), 0.6)]);
  }
  return pts;
}
