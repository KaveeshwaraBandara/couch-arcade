// What the relay accepts. Kept apart from index.js because a Worker's main module may only export
// handlers and Durable Object classes (and so this can be unit-tested in plain Node).

// Bump when messages change in a way old pages can't handle; older pages are asked to refresh.
// Keep in step with PROTOCOL in web/js/config.js.
export const PROTOCOL = 2;

// The only messages a phone may send, rebuilt from checked fields (anything else is dropped).
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);
// A number from a phone, rounded and clamped; undefined if it's missing or not a number.
const num = (v, lo, hi) => (v === undefined || v === null || v === "" || !Number.isFinite(Number(v)) ? undefined : Math.max(lo, Math.min(hi, Math.round(Number(v)))));
export function cleanControllerMessage(m) {
  switch (m.t) {
    case "in": {
      // Controls. Racing: steering s, a BOOST press b, BOOST held h, and the gamepad's pedals
      // (gas g and brake k, 0…100) with DRIFT held d. Saucer Sumo: the stick x and y (-100…100),
      // a DASH press d and BRACE held b. Each field is kept only if it's there and sensible.
      const out = { t: "in" };
      const s = num(m.s, -100, 100), x = num(m.x, -100, 100), y = num(m.y, -100, 100);
      if (s !== undefined) Object.assign(out, { s, b: m.b === true, h: m.h === true });
      else if (x !== undefined && y !== undefined) Object.assign(out, { x, y, b: m.b === true });
      else return null;
      const g = num(m.g, 0, 100), k = num(m.k, 0, 100);
      if (g !== undefined) Object.assign(out, { g, k: k ?? 0 });
      if (m.d !== undefined) out.d = m.d === true;
      return out;
    }
    case "cam": return { t: "cam" }; // racing: change this player's camera on the big screen
    case "ping": {
      const out = { t: "ping", id: int(m.id, 0, 1e9) ?? 0 };
      const rtt = int(Math.round(Number(m.rtt)), 0, 60000);
      if (rtt !== undefined) out.rtt = rtt;
      return out;
    }
    case "pick": return { t: "pick", color: int(m.color, 0, 31), model: int(m.model, 0, 31) };
    case "ready": return { t: "ready", on: m.on === true };
    case "vote": return typeof m.id === "string" && /^[a-z0-9-]{1,24}$/i.test(m.id) ? { t: "vote", id: m.id } : null;
    case "use": return { t: "use" };
    case "aim": {
      // Bowling: where the ball lines up, x from -100 (left) to 100 (right). Mini golf: the aim as
      // an angle a, in thousandths of a radian (-3142…3142, 0 is straight up the hole).
      const x = num(m.x, -100, 100), a = num(m.a, -3142, 3142);
      if (x !== undefined) return { t: "aim", x };
      return a !== undefined ? { t: "aim", a } : null;
    }
    case "bowl": { // bowling: a throw with speed 0…100 and curve -100…100
      const s = Number(m.s), c = Number(m.c);
      if (!Number.isFinite(s) || !Number.isFinite(c)) return null;
      return { t: "bowl", s: Math.max(0, Math.min(100, Math.round(s))), c: Math.max(-100, Math.min(100, Math.round(c))) };
    }
    case "putt": { // mini golf: a putt with power p (0…1000) along the angle a (as in aim)
      const p = num(m.p, 0, 1000), a = num(m.a, -3142, 3142);
      return p !== undefined && a !== undefined ? { t: "putt", p, a } : null;
    }
    case "start": return { t: "start" };
    default: return null;
  }
}

