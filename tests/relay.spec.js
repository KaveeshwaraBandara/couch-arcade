// The relay itself (wrangler dev on port 8788), talked to directly over WebSockets from Node.
import { test, expect } from "@playwright/test";

const HTTP = "http://localhost:8788";
const WS = "ws://localhost:8788";
let n = 0;
// A fresh, valid room code for each test (4 characters, no I, O, 0 or 1).
const room = () => "ABCDEFGHJKLMNPQRSTUVWXYZ23456789".split("").sort(() => Math.random() - 0.5).slice(0, 3).join("") + "Z";

// Opens a socket and records everything it receives.
function client(code, role, params = {}) {
  const qs = new URLSearchParams({ role, name: role, pid: `${role}${++n}`, v: "2", ...params });
  const ws = new WebSocket(`${WS}/room/${code}?${qs}`);
  const got = [];
  const closed = new Promise((resolve) => ws.addEventListener("close", (e) => resolve({ code: e.code, reason: e.reason })));
  ws.addEventListener("message", (e) => got.push(JSON.parse(e.data)));
  const opened = new Promise((resolve, reject) => { ws.addEventListener("open", resolve); ws.addEventListener("error", reject); });
  return {
    ws, got, closed, opened,
    send: (obj) => ws.send(typeof obj === "string" ? obj : JSON.stringify(obj)),
    // Waits for a message that matches.
    next: (match, ms = 5000) => expect.poll(() => got.find(match), { timeout: ms }).toBeTruthy().then(() => got.find(match)),
  };
}
const settle = (ms = 400) => new Promise((r) => setTimeout(r, ms));

test("only room codes the game would make are accepted", async () => {
  expect((await fetch(`${HTTP}/health`)).status).toBe(200);
  expect((await fetch(`${HTTP}/room/ABCD`)).status).toBe(426); // fine, just not a WebSocket
  expect((await fetch(`${HTTP}/room/abcd`)).status).toBe(426); // lower case is fine too
  for (const bad of ["AB", "ABCDE", "IIII", "OO00", "AB%3C", "AB-D"]) {
    expect((await fetch(`${HTTP}/room/${bad}`)).status, bad).toBe(404);
  }
});

test("an out-of-date page is told to refresh, and isn't let in", async () => {
  const old = client(room(), "controller", { v: "1" });
  const why = await old.next((m) => m.t === "error");
  expect(why.code).toBe("old");
  expect(why.reason).toMatch(/refresh/i);
  expect((await old.closed).code).toBe(4004);
});

test("phones can only send known messages, checked and stamped with who sent them", async () => {
  const code = room();
  const host = client(code, "host");
  await host.opened;
  const phone = client(code, "controller");
  await phone.opened;
  await host.next((m) => m.t === "join");
  phone.send("not json at all");
  phone.send({ t: "evil", payload: "x" });
  phone.send({ t: "in", s: "fast" });
  phone.send([1, 2, 3]);
  phone.send({ t: "in", s: 150, b: true, extra: "<script>" });
  const msg = await host.next((m) => m.from);
  await settle();
  expect(host.got.filter((m) => m.from)).toEqual([{ from: msg.from, m: { t: "in", s: 100, b: true, h: false } }]);
});

test("a flood from one phone is cut down to about 40 messages a second", async () => {
  const code = room();
  const host = client(code, "host");
  await host.opened;
  const phone = client(code, "controller");
  await phone.opened;
  await host.next((m) => m.t === "join");
  for (let i = 0; i < 300; i++) phone.send({ t: "in", s: i % 100 });
  await settle(1000);
  const through = host.got.filter((m) => m.from).length;
  expect(through).toBeGreaterThanOrEqual(30);
  expect(through).toBeLessThanOrEqual(90); // 40 at once, plus a refill of 40 a second
});

test("screens can only ping; the host's messages reach the right people", async () => {
  const code = room();
  const host = client(code, "host");
  await host.opened;
  const screen = client(code, "screen");
  await screen.opened;
  await host.next((m) => m.t === "screenJoin");
  screen.send({ t: "in", s: 50 });
  screen.send({ t: "ping", id: 3 });
  expect((await screen.next((m) => m.t === "pong")).id).toBe(3);
  host.send({ to: "screens", m: { t: "state", hello: 1 } });
  host.send({ to: "<script>", m: { t: "x" } });
  host.send({ m: { t: "no-target" } });
  await screen.next((m) => m.t === "state");
  await settle();
  expect(host.got.filter((m) => m.from)).toEqual([]); // the screen's "in" went nowhere
  expect(screen.got.filter((m) => ["x", "no-target"].includes(m.t))).toEqual([]);
});

test("a room whose host left closes (after 8 s here; 10 minutes for real)", async () => {
  const code = room();
  const host = client(code, "host");
  await host.opened;
  const phone = client(code, "controller");
  await phone.opened;
  host.ws.close();
  await phone.next((m) => m.t === "host" && m.online === false);
  const bye = await phone.next((m) => m.t === "error", 15_000);
  expect(bye.code).toBe("closed");
  expect((await phone.closed).code).toBe(4003);
});

test("the room stays open if the host comes back in time", async () => {
  const code = room();
  const host = client(code, "host");
  await host.opened;
  const phone = client(code, "controller");
  await phone.opened;
  host.ws.close();
  await settle(1000);
  const again = client(code, "host");
  await again.opened;
  await settle(8500); // past the moment the room would have closed without its host
  expect(phone.ws.readyState).toBe(WebSocket.OPEN);
  expect(phone.got.some((m) => m.t === "error")).toBe(false);
});

test("/stats counts open rooms, and nothing else", async () => {
  const count = async () => (await (await fetch(`${HTTP}/stats`)).json()).rooms;
  const stats = await (await fetch(`${HTTP}/stats`)).json();
  expect(Object.keys(stats)).toEqual(["rooms"]);
  const before = await count();
  const host = client(room(), "host");
  await host.opened;
  await expect.poll(count).toBe(before + 1);
  host.ws.close();
  await expect.poll(count, { timeout: 20_000 }).toBe(before);
});

test("the host is told how many screens are watching (it only sends snapshots then)", async () => {
  const code = room();
  const host = client(code, "host");
  await host.opened;
  expect((await host.next((m) => m.t === "screens")).n).toBe(0);
  const screen = client(code, "screen");
  await screen.opened;
  expect((await host.next((m) => m.t === "screenJoin")).n).toBe(1);
  screen.ws.close();
  await expect.poll(() => host.got.filter((m) => m.t === "screens").at(-1)?.n === 0 && host.got.filter((m) => m.t === "screens").length === 2).toBe(true);
});
