import { relayUrl } from "./config.js";

// A WebSocket to the relay that reconnects by itself.
// onMessage(obj) gets every parsed message; onStatus(state) gets "connecting" | "open" | "closed".
export function connect({ room, role, name = "", pid = "", onMessage, onStatus }) {
  let ws = null;
  let stopped = false;
  let retry = 0;
  let timer = null;

  const open = () => {
    if (stopped) return;
    onStatus?.("connecting");
    const qs = new URLSearchParams({ role, name, pid });
    ws = new WebSocket(`${relayUrl()}/room/${room}?${qs}`);
    ws.onopen = () => { retry = 0; onStatus?.("open"); };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      onMessage?.(msg);
    };
    ws.onclose = (e) => {
      onStatus?.("closed", e.code, e.reason);
      // 4000 = a newer host took over this room; 4002 = room full. Don't fight those.
      if (stopped || e.code === 4000 || e.code === 4002) return;
      const wait = Math.min(8000, 500 * 2 ** retry++);
      timer = setTimeout(open, wait);
    };
    ws.onerror = () => {};
  };
  open();

  return {
    send(obj) {
      if (ws && ws.readyState === 1) { ws.send(JSON.stringify(obj)); return true; }
      return false;
    },
    get open() { return !!ws && ws.readyState === 1; },
    close() { stopped = true; clearTimeout(timer); ws?.close(); },
  };
}

export function makeRoomCode() {
  // No I, O, 0, 1 so codes are easy to read out loud.
  const abc = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
  let s = "";
  const r = crypto.getRandomValues(new Uint8Array(4));
  for (const b of r) s += abc[b % abc.length];
  return s;
}

export function cleanCode(s) {
  return (s || "").toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8);
}
