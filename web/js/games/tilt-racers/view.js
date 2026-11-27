// Tilt Racers' picture on a big screen: the realistic 3D view (render3d/) or the classic 2D one
// (render/), and switching between them. The 3D code is only downloaded when it's used.
import { createRenderer } from "../../render/renderer.js";

// Can this browser draw 3D at all? (Very old TVs and tablets may not have WebGL 2.)
function canDo3D() {
  try { return !!document.createElement("canvas").getContext("webgl2"); } catch { return false; }
}

export function createRaceView(canvas, { mode = "3d", onError } = {}) {
  let current = null; // { kind, r }
  let low = false;
  let look = {};
  let split = true;
  let el = canvas;
  let ready = null;

  // A WebGL canvas can't be handed from one renderer to another: each one gets a fresh canvas.
  function freshCanvas() {
    const c = el.cloneNode(false);
    el.replaceWith(c);
    el = c;
    return c;
  }

  function use(kind) {
    if (kind === "3d" && !canDo3D()) kind = "2d";
    if (current?.kind === kind) return ready;
    const old = current;
    current = { kind, r: null };
    const mine = current;
    const c = old ? freshCanvas() : el;
    old?.destroy?.();
    const make = kind === "3d"
      ? import("../../render3d/index.js").then((m) => m.createRenderer3D(c))
      // removeView: false keeps the canvas in the page, so whoever made it can swap in a new one.
      : createRenderer(c).then((r) => ({ ...r, destroy: () => r.app.destroy({ removeView: false }, { children: true }) }));
    ready = make.then((r) => {
      if (current !== mine) { r.destroy(); return; }
      mine.r = r;
      mine.destroy = () => r.destroy();
      r.setLow(low);
      r.setLook?.(look);
      r.setSplit?.(split);
    }).catch((err) => {
      if (kind === "3d") { console.warn("3D view failed; using 2D.", err); current = null; return use("2d"); }
      onError?.(err);
      throw err;
    });
    current.destroy = () => { ready.then(() => mine.r?.destroy()).catch(() => {}); };
    return ready;
  }

  ready = use(mode);

  return {
    get ready() { return ready; },
    get kind() { return current?.kind; },
    use,
    frame(race, dt, events, alpha) {
      current?.r?.frame(race, dt, events, alpha);
    },
    setLow(on) { low = on; current?.r?.setLow(on); },
    setLook(l) { look = { ...look, ...l }; current?.r?.setLook?.(look); },
    setSplit(on) { split = on; current?.r?.setSplit?.(on); },
    cycleCamera: (pid) => current?.r?.cycleCamera?.(pid),
    destroy() { current?.destroy?.(); current = null; },
  };
}
