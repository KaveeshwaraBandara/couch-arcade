// What the relay accepts. Kept apart from index.js because a Worker's main module may only export
// handlers and Durable Object classes (and so this can be unit-tested in plain Node).

// Bump when messages change in a way old pages can't handle; older pages are asked to refresh.
// Keep in step with PROTOCOL in web/js/config.js.
export const PROTOCOL = 2;

// The only messages a phone may send, rebuilt from checked fields (anything else is dropped).
const int = (v, lo, hi) => (Number.isInteger(v) && v >= lo && v <= hi ? v : undefined);
export function cleanControllerMessage(m) {
  switch (m.t) {
    case "in": {
      const s = Number(m.s);
      if (!Number.isFinite(s)) return null;
      return { t: "in", s: Math.max(-100, Math.min(100, Math.round(s))), b: m.b === true, h: m.h === true };
    }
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
    case "start": return { t: "start" };
    default: return null;
  }
}

