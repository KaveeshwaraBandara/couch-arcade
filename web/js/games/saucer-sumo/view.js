// Saucer Sumo's picture on a big screen: the 3D arena (render3d/), or a flat top-down arena
// (render/) on browsers without WebGL 2 (very old TVs and tablets). The 3D code is only
// downloaded when it's used.
import { createSumo2D } from "./render/flat.js";

function canDo3D() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}

// Resolves to a renderer: { frame(game, dt, events), setLow(on), destroy() }.
export async function createSumoView(canvas) {
  if (canDo3D()) {
    try {
      const { createSumo3D } = await import("./render3d/index.js");
      return await createSumo3D(canvas);
    } catch (err) {
      console.warn("3D Saucer Sumo failed; using 2D.", err);
      const fresh = canvas.cloneNode(false); // a canvas that tried WebGL 2 can't switch to another context
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
  }
  return createSumo2D(canvas);
}
