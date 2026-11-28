// Strike Night's picture on a big screen: the 3D bowling centre (render3d/), or the classic 2D
// lane (render/) on browsers without WebGL 2 (very old TVs and tablets). The 3D code is only
// downloaded when it's used.
import { createBowlingRenderer } from "./render/renderer.js";

function canDo3D() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}

// Resolves to a renderer: { frame(game, dt, events), setLow(on), destroy() }.
export async function createBowlingView(canvas) {
  if (canDo3D()) {
    try {
      const { createBowling3D } = await import("./render3d/index.js");
      return await createBowling3D(canvas);
    } catch (err) {
      console.warn("3D bowling failed; using 2D.", err);
      const fresh = canvas.cloneNode(false); // a canvas that tried WebGL 2 can't switch to another context
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
  }
  return createBowlingRenderer(canvas);
}
