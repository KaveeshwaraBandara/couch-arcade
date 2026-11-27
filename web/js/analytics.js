// Counts visits with Cloudflare Web Analytics when a token is set in config.js. It uses no
// cookies and stores nothing on the device. Off during development and on this computer, and
// for anyone whose browser asks sites not to track them.
import { ANALYTICS_TOKEN } from "./config.js";

export function analyticsOn() {
  const local = ["localhost", "127.0.0.1"].includes(location.hostname);
  return !!ANALYTICS_TOKEN && import.meta.env.PROD && !local && navigator.doNotTrack !== "1";
}

export function startAnalytics() {
  if (!analyticsOn()) return false;
  const s = document.createElement("script");
  s.defer = true;
  s.src = "https://static.cloudflareinsights.com/beacon.min.js";
  s.dataset.cfBeacon = JSON.stringify({ token: ANALYTICS_TOKEN });
  document.head.append(s);
  return true;
}
