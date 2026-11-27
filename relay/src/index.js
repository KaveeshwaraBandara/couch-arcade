// Couch Arcade relay: a tiny Cloudflare Worker + Durable Object.
// Each room code gets one Durable Object ("Room") that passes messages between:
//   host       - the laptop running the game (exactly one per room)
//   controller - a phone acting as a gamepad (many)
//   screen     - a remote viewer that mirrors the host's game (many)
//
// URL: wss://<worker>/room/<CODE>?role=host|controller|screen&name=<name>&pid=<player id>&v=<protocol>
//
// Uses the WebSocket Hibernation API so idle rooms cost nothing.
//
// Protection (everything here runs on the free plan, so misuse costs us our daily budget):
//   - room codes must look like the ones the game makes (4 letters/digits, no I, O, 0 or 1)
//   - each socket may send at most RATE messages a second; extra ones are dropped
//   - phones may only send known message types; the host may only send {to, m}; screens only ping
//   - a room that has had no host for ROOM_IDLE_MS closes all its sockets
//   - pages older than the current protocol are told to refresh
//
// GET /stats returns {"rooms": <number of open rooms>} for debugging (nothing personal).

import { DurableObject } from "cloudflare:workers";
import { PROTOCOL, cleanControllerMessage } from "./protocol.js";

const MAX_CONTROLLERS = 8;
const MAX_SCREENS = 16;
const MAX_MSG_BYTES = 16 * 1024;
const RATE = 40; // messages per second per socket (phones send at most 20, the host ~35 with 8 phones)
const ROOM_IDLE_MS = 10 * 60 * 1000; // close a room this long after its host left
const CODE = /^[A-HJ-NP-Z2-9]{4}$/; // the same alphabet as makeRoomCode() in web/js/net.js

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const cors = { "access-control-allow-origin": "*" };

    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response("Couch Arcade relay is running.", { headers: { "content-type": "text/plain", ...cors } });
    }
    // How many rooms are open right now. Just a number: no codes, names or anything personal.
    if (url.pathname === "/stats") {
      return env.STATS.get(env.STATS.idFromName("stats")).fetch("https://stats/count");
    }

    const match = url.pathname.match(/^\/room\/([^/]+)$/);
    const code = match?.[1].toUpperCase();
    if (!code || !CODE.test(code)) return new Response("Not found", { status: 404 });
    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    return stub.fetch(request);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
    this.idleMs = Number(env.ROOM_IDLE_MS) || ROOM_IDLE_MS;
    this.buckets = new WeakMap(); // socket -> { tokens, at } for the rate limit
  }

  async fetch(request) {
    const url = new URL(request.url);
    const code = url.pathname.split("/").pop().toUpperCase();
    const role = url.searchParams.get("role");
    if (!["host", "controller", "screen"].includes(role)) {
      return new Response("Bad role", { status: 400 });
    }

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

    const version = Number(url.searchParams.get("v")) || 1;
    if (version < PROTOCOL) {
      return this.refuse(client, server, "This page is out of date. Please refresh it to keep playing.", 4004, "old");
    }

    // Names are shown on the big screen: keep them short and free of control characters.
    const name = (url.searchParams.get("name") || "Player").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 16) || "Player";
    // A phone keeps its player id across reconnects so it gets its car back.
    let pid = (url.searchParams.get("pid") || "").replace(/[^a-z0-9]/gi, "").slice(0, 16);
    if (!pid) pid = crypto.randomUUID().slice(0, 8);

    if (role === "host") {
      // Only one host per room: a new host replaces the old one.
      for (const ws of this.ctx.getWebSockets("host")) {
        try { ws.close(4000, "Replaced by a new host"); } catch {}
      }
    } else if (role === "controller") {
      // A reconnecting phone replaces its own old socket.
      for (const ws of this.ctx.getWebSockets("controller")) {
        if (ws.deserializeAttachment()?.pid === pid) {
          try { ws.close(4001, "Reconnected"); } catch {}
        }
      }
      const live = this.ctx.getWebSockets("controller").filter((ws) => ws.readyState === 1);
      if (live.length >= MAX_CONTROLLERS) return this.refuse(client, server, "Room is full", 4002, "full");
    } else if (role === "screen") {
      if (this.ctx.getWebSockets("screen").length >= MAX_SCREENS) return this.refuse(client, server, "Too many screens", 4002, "full");
    }

    const firstInRoom = this.liveSockets().length === 0;
    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, pid, name, code });
    if (firstInRoom) await this.listRoom(true);

    const hasHost = this.ctx.getWebSockets("host").some((ws) => ws !== server && ws.readyState === 1);
    server.send(JSON.stringify({ t: "welcome", role, pid, hasHost: role === "host" || hasHost }));

    if (role === "controller") {
      this.sendToHost({ t: "join", pid, name });
    } else if (role === "screen") {
      this.sendToHost({ t: "screenJoin", n: this.screenCount() });
    } else if (role === "host") {
      // Tell the new host who is already here, and tell everyone the host is back.
      for (const ws of this.ctx.getWebSockets("controller")) {
        const a = ws.deserializeAttachment();
        if (a) server.send(JSON.stringify({ t: "join", pid: a.pid, name: a.name }));
      }
      this.broadcast(["controller", "screen"], { t: "host", online: true });
      server.send(JSON.stringify({ t: "screens", n: this.screenCount() }));
    }
    await this.updateIdleAlarm(role === "host" ? server : null);

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > MAX_MSG_BYTES) return;
    const me = ws.deserializeAttachment();
    if (!me || !this.allow(ws)) return;
    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    if (!msg || typeof msg !== "object" || Array.isArray(msg)) return;

    if (me.role === "controller") {
      // Phones only ever talk to the host. Only known messages get through, rebuilt from their
      // checked fields, and stamped with who sent them.
      const clean = cleanControllerMessage(msg);
      if (clean) this.sendRawToHost(`{"from":"${me.pid}","m":${JSON.stringify(clean)}}`);
      return;
    }

    // The host and screens time their connection by pinging the relay itself.
    if (msg.t === "ping") {
      safeSend(ws, JSON.stringify({ t: "pong", id: Number(msg.id) || 0 }));
      return;
    }

    if (me.role === "host") {
      // Host messages: {to:"screens"|"controllers"|"all"|<pid>, m:{...}}
      if (typeof msg.to !== "string" || !msg.m || typeof msg.m !== "object") return;
      const body = JSON.stringify(msg.m);
      if (msg.to === "screens") this.broadcastRaw(["screen"], body);
      else if (msg.to === "controllers") this.broadcastRaw(["controller"], body);
      else if (msg.to === "all") this.broadcastRaw(["screen", "controller"], body);
      else if (/^[a-z0-9]{1,16}$/i.test(msg.to)) {
        for (const c of this.ctx.getWebSockets("controller")) {
          if (c.deserializeAttachment()?.pid === msg.to) safeSend(c, body);
        }
      }
    }
    // Screens are view-only: anything else they send is ignored.
  }

  async webSocketClose(ws, code) {
    const me = ws.deserializeAttachment();
    try { ws.close(code === 1005 ? 1000 : code, "bye"); } catch {}
    if (!me) return;
    if (me.role === "controller" && code !== 4001) {
      this.sendToHost({ t: "leave", pid: me.pid });
    } else if (me.role === "host" && code !== 4000) {
      this.broadcast(["controller", "screen"], { t: "host", online: false });
    } else if (me.role === "screen") {
      this.sendToHost({ t: "screens", n: this.screenCount() });
    }
    if (this.liveSockets().length === 0) await this.listRoom(false);
    else await this.updateIdleAlarm();
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws, 1011);
  }

  // The room has had no host for too long: say goodbye and close everything.
  async alarm() {
    if (this.hostOnline()) return;
    const bye = JSON.stringify({ t: "error", code: "closed", reason: "This room closed because the big screen left. Start or join a new room." });
    for (const ws of this.ctx.getWebSockets()) {
      safeSend(ws, bye);
      try { ws.close(4003, "Room closed"); } catch {}
    }
    await this.listRoom(false);
  }

  // Starts the idle countdown when there's no host, and cancels it when one is connected.
  async updateIdleAlarm(newHost = null) {
    if (newHost || this.hostOnline()) {
      await this.ctx.storage.deleteAlarm();
    } else if (!(await this.ctx.storage.getAlarm())) {
      await this.ctx.storage.setAlarm(Date.now() + this.idleMs);
    }
  }

  // Lets a socket in just long enough to say why it can't stay, then closes it. (Accepting it
  // through the hibernation API like every other socket avoids a "connection lost" error.)
  refuse(client, server, reason, closeCode, code) {
    this.ctx.acceptWebSocket(server, ["refused"]);
    server.send(JSON.stringify({ t: "error", code, reason }));
    server.close(closeCode, reason);
    return new Response(null, { status: 101, webSocket: client });
  }

  // How many remote screens are watching (the host only sends snapshots when there are some).
  screenCount() {
    return this.ctx.getWebSockets("screen").filter((ws) => ws.readyState === 1).length;
  }

  liveSockets() {
    return this.ctx.getWebSockets().filter((ws) => ws.readyState === 1);
  }

  // Tells the stats counter whether this room is open (it only ever sees this object's id).
  async listRoom(open) {
    try {
      const stats = this.env.STATS.get(this.env.STATS.idFromName("stats"));
      await stats.fetch(`https://stats/${open ? "open" : "close"}`, { method: "POST", body: this.ctx.id.toString() });
    } catch {}
  }

  hostOnline() {
    return this.ctx.getWebSockets("host").some((ws) => ws.readyState === 1);
  }

  // Rate limit: a bucket of RATE tokens per socket, refilled RATE per second. No token, no message.
  allow(ws) {
    const now = Date.now();
    const b = this.buckets.get(ws) ?? { tokens: RATE, at: now };
    b.tokens = Math.min(RATE, b.tokens + ((now - b.at) / 1000) * RATE);
    b.at = now;
    this.buckets.set(ws, b);
    if (b.tokens < 1) return false;
    b.tokens -= 1;
    return true;
  }

  sendToHost(obj) {
    this.sendRawToHost(JSON.stringify(obj));
  }

  sendRawToHost(raw) {
    for (const ws of this.ctx.getWebSockets("host")) safeSend(ws, raw);
  }

  broadcast(tags, obj) {
    this.broadcastRaw(tags, JSON.stringify(obj));
  }

  broadcastRaw(tags, raw) {
    for (const tag of tags) {
      for (const ws of this.ctx.getWebSockets(tag)) safeSend(ws, raw);
    }
  }
}

// Counts open rooms for /stats. Rooms register by their Durable Object id (a long random-looking
// string); no room codes, names or anything personal are stored.
export class Stats extends DurableObject {
  async fetch(request) {
    const url = new URL(request.url);
    const now = Date.now();
    const rooms = (await this.ctx.storage.get("rooms")) ?? {};
    if (url.pathname === "/open" || url.pathname === "/close") {
      const id = (await request.text()).slice(0, 80);
      if (url.pathname === "/open") rooms[id] = now;
      else delete rooms[id];
      // Forget rooms we never heard close (after a crash, say) once they're a day old.
      for (const [k, t] of Object.entries(rooms)) if (now - t > 24 * 3600 * 1000) delete rooms[k];
      await this.ctx.storage.put("rooms", rooms);
      return new Response("ok");
    }
    return new Response(JSON.stringify({ rooms: Object.keys(rooms).length }), {
      headers: { "content-type": "application/json", "access-control-allow-origin": "*", "cache-control": "no-store" },
    });
  }
}

function safeSend(ws, raw) {
  try { if (ws.readyState === 1) ws.send(raw); } catch {}
}

