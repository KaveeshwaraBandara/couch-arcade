// After you deploy the relay (see README), paste its address here.
// It looks like: wss://couch-arcade-relay.YOUR-NAME.workers.dev
export const RELAY_URL = "wss://couch-arcade-relay.imanchanabandara.workers.dev";

// Cloudflare Web Analytics (free, no cookies, doesn't follow people across sites).
// To switch it on: Cloudflare dashboard → Analytics & Logs → Web Analytics → Add a site, then copy
// the token from the snippet it shows ("token": "…") into the quotes below. Empty = off.
export const ANALYTICS_TOKEN = "";

// The message format version. The relay asks pages older than its own version to refresh.
// Keep in step with PROTOCOL in relay/src/protocol.js (deploy the relay and the site together).
export const PROTOCOL = 2;

// Works out which relay to use:
//  1. ?relay=ws://... in the page address (handy for testing)
//  2. a local relay when the page itself is served from this computer
//  3. RELAY_URL above
export function relayUrl() {
  const q = new URLSearchParams(location.search).get("relay");
  if (q) return q.replace(/\/$/, "");
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  if (local && RELAY_URL.includes("YOUR-NAME")) return "ws://localhost:8787";
  return RELAY_URL.replace(/\/$/, "");
}

// Keeps ?relay= on links we generate (QR codes, invite links), so test setups keep working.
export function withRelayParam(url) {
  const q = new URLSearchParams(location.search).get("relay");
  if (!q) return url;
  const u = new URL(url, location.href);
  u.searchParams.set("relay", q);
  return u.toString();
}
