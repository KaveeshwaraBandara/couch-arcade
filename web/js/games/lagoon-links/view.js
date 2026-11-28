// Lagoon Links' picture on a big screen: the 3D island (render3d/), or a flat top-down course
// (render/) on browsers without WebGL 2 (very old TVs and tablets). The 3D code is only
// downloaded when it's used.
import { createLinks2D } from "./render/flat.js";

function canDo3D() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}

// Resolves to a renderer: { frame(game, dt, events), setLow(on), destroy() }.
export async function createLinksView(canvas) {
  if (canDo3D()) {
    try {
      const { createLinks3D } = await import("./render3d/index.js");
      return await createLinks3D(canvas);
    } catch (err) {
      console.warn("3D Lagoon Links failed; using 2D.", err);
      const fresh = canvas.cloneNode(false); // a canvas that tried WebGL 2 can't switch to another context
      canvas.replaceWith(fresh);
      canvas = fresh;
    }
  }
  return createLinks2D(canvas);
}
