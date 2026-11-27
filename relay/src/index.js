// Couch Arcade relay: a tiny Cloudflare Worker + Durable Object.
// Each room code gets one Durable Object ("Room") that passes messages between:
//   host       - the laptop running the game (exactly one per room)
//   controller - a phone acting as a gamepad (many)
//   screen     - a remote viewer that mirrors the host's game (many)
//
// URL: wss://<worker>/room/<CODE>?role=host|controller|screen&name=<name>&pid=<player id>
//
// Uses the WebSocket Hibernation API so idle rooms cost nothing.

import { DurableObject } from "cloudflare:workers";

const MAX_CONTROLLERS = 8;
const MAX_SCREENS = 16;
const MAX_MSG_BYTES = 16 * 1024;

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/" || url.pathname === "/health") {
      return new Response("Couch Arcade relay is running.", {
        headers: { "content-type": "text/plain", "access-control-allow-origin": "*" },
      });
    }

    const match = url.pathname.match(/^\/room\/([A-Z0-9]{4,8})$/i);
    if (!match) return new Response("Not found", { status: 404 });

    if (request.headers.get("Upgrade") !== "websocket") {
      return new Response("Expected a WebSocket", { status: 426 });
    }

    const code = match[1].toUpperCase();
    const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
    return stub.fetch(request);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) {
    super(ctx, env);
  }

  async fetch(request) {
    const url = new URL(request.url);
    const role = url.searchParams.get("role");
    if (!["host", "controller", "screen"].includes(role)) {
      return new Response("Bad role", { status: 400 });
    }

    const name = (url.searchParams.get("name") || "Player").slice(0, 16);
    // A phone keeps its player id across reconnects so it gets its car back.
    let pid = (url.searchParams.get("pid") || "").replace(/[^a-z0-9]/gi, "").slice(0, 16);
    if (!pid) pid = crypto.randomUUID().slice(0, 8);

    const pair = new WebSocketPair();
    const [client, server] = Object.values(pair);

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
      if (live.length >= MAX_CONTROLLERS) {
        return refuse(client, server, "Room is full");
      }
    } else if (role === "screen") {
      if (this.ctx.getWebSockets("screen").length >= MAX_SCREENS) {
        return refuse(client, server, "Too many screens");
      }
    }

    this.ctx.acceptWebSocket(server, [role]);
    server.serializeAttachment({ role, pid, name });

    const hasHost = this.ctx.getWebSockets("host").some((ws) => ws !== server && ws.readyState === 1);
    server.send(JSON.stringify({ t: "welcome", role, pid, hasHost: role === "host" || hasHost }));

    if (role === "controller") {
      this.sendToHost({ t: "join", pid, name });
    } else if (role === "screen") {
      this.sendToHost({ t: "screenJoin" });
    } else if (role === "host") {
      // Tell the new host who is already here, and tell everyone the host is back.
      for (const ws of this.ctx.getWebSockets("controller")) {
        const a = ws.deserializeAttachment();
        if (a) server.send(JSON.stringify({ t: "join", pid: a.pid, name: a.name }));
      }
      this.broadcast(["controller", "screen"], { t: "host", online: true });
    }

    return new Response(null, { status: 101, webSocket: client });
  }

  async webSocketMessage(ws, raw) {
    if (typeof raw !== "string" || raw.length > MAX_MSG_BYTES) return;
    const me = ws.deserializeAttachment();
    if (!me) return;

    if (me.role === "controller") {
      // Phones only ever talk to the host. Stamp the message with who sent it.
      // Raw JSON is forwarded without parsing, to keep it fast.
      this.sendRawToHost(`{"from":"${me.pid}","m":${raw}}`);
      return;
    }

    let msg;
    try { msg = JSON.parse(raw); } catch { return; }
    // The host and screens time their connection by pinging the relay itself.
    if (msg?.t === "ping") {
      safeSend(ws, JSON.stringify({ t: "pong", id: msg.id }));
      return;
    }

    if (me.role === "host") {
      // Host messages: {to:"screens"|"controllers"|"all"|<pid>, m:{...}}
      const body = JSON.stringify(msg.m ?? {});
      if (msg.to === "screens") this.broadcastRaw(["screen"], body);
      else if (msg.to === "controllers") this.broadcastRaw(["controller"], body);
      else if (msg.to === "all") this.broadcastRaw(["screen", "controller"], body);
      else if (typeof msg.to === "string") {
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
    }
  }

  async webSocketError(ws) {
    await this.webSocketClose(ws, 1011);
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

function safeSend(ws, raw) {
  try { if (ws.readyState === 1) ws.send(raw); } catch {}
}

function refuse(client, server, reason) {
  server.accept();
  server.send(JSON.stringify({ t: "error", reason }));
  server.close(4002, reason);
  return new Response(null, { status: 101, webSocket: client });
}
