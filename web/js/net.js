import { relayUrl, PROTOCOL } from "./config.js";

// Close codes from the relay that mean "don't try again":
//   4000 a newer host took over this room   4002 room full
//   4003 room closed (its host left long ago)   4004 this page is out of date
const FINAL = new Set([4000, 4002, 4003, 4004]);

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
    const qs = new URLSearchParams({ role, name, pid, v: PROTOCOL });
    ws = new WebSocket(`${relayUrl()}/room/${room}?${qs}`);
    ws.onopen = () => { retry = 0; onStatus?.("open"); };
    ws.onmessage = (e) => {
      let msg;
      try { msg = JSON.parse(e.data); } catch { return; }
      // The relay explains before it closes for good (room closed, page out of date, room full):
      // stop here instead of waiting for the close to arrive, and don't reconnect.
      if (msg.t === "error" && ["closed", "old", "full"].includes(msg.code)) stopped = true;
      onMessage?.(msg);
    };
    ws.onclose = (e) => {
      onStatus?.("closed", e.code, e.reason);
      if (stopped || FINAL.has(e.code)) return;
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

// Room codes are 4 characters from the alphabet above (the relay refuses anything else).
export function isRoomCode(code) {
  return /^[A-HJ-NP-Z2-9]{4}$/.test(code);
}
