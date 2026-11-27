// The camera: a perspective view down the lane from just behind the bowler, which follows the
// ball and stops close to the pins to watch them fall, then flies back for the next ball.
// project(x, y, z) turns a lane point (cm; y = height above the lane) into screen pixels.
import { HEAD_PIN_Z, AIM_RANGE } from "../constants.js";

const EYE_HEIGHT = 105; // cm above the lane
const FOCAL = 1.3; // focal length, in screen heights
const HORIZON = 0.3; // where the far end of the lane meets the eye, from the top of the screen
export const NEAR = 40; // nothing closer than this to the camera is drawn
const AIM_Z = -280; // behind the foul line, for aiming
const PIN_Z = HEAD_PIN_Z - 340; // close to the pins, to watch them fall
const LOBBY_Z = HEAD_PIN_Z - 620; // the pins waiting behind the lobby and results

export function createCamera() {
  return { z: LOBBY_Z, x: 0 };
}

// Where the camera wants to be right now, and how quickly it should get there.
function target(game) {
  if (game.phase === "rolling" && game.ball) {
    // Follow the ball, then stop near the pins. Lean a little toward it as it curves.
    return { z: Math.max(AIM_Z, Math.min(game.ball.z - 300, PIN_Z)), x: game.ball.gutter ? 0 : game.ball.x * 0.25, rate: 7 };
  }
  if (game.phase === "rolling" || game.phase === "score") return { z: PIN_Z, x: 0, rate: 3 };
  if (game.phase === "intro" || game.phase === "aim") return { z: AIM_Z, x: game.aim * AIM_RANGE * 0.3, rate: 2.2 };
  return { z: LOBBY_Z, x: 0, rate: 1.5 };
}

export function stepCamera(cam, game, dt) {
  const t = target(game);
  const k = 1 - Math.exp(-dt * t.rate);
  cam.z += (t.z - cam.z) * k;
  cam.x += (t.x - cam.x) * k;
}

export function projector(cam, w, h) {
  const f = h * FOCAL, cx = w / 2, horizon = h * HORIZON;
  return (x, y, z) => {
    const s = f / Math.max(NEAR, z - cam.z); // screen pixels per cm at that distance
    return [cx + (x - cam.x) * s, horizon + (EYE_HEIGHT - y) * s, s];
  };
}
