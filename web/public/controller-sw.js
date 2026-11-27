// Service worker for the phone controller only. It's registered with scope "play.html", so it
// never sees the host, screen or home pages, and the only files it caches are the ones the
// controller page itself loads.
//
// Network first: you always get the latest version when online. The cache is a fallback so the
// controller still opens (and shows its "reconnecting" state) on a flaky connection.
const CACHE = "controller-v1";
const SHELL = ["play.html", "controller.webmanifest", "icons/icon-192.png", "icons/icon-512.png"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("controller-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const req = event.request;
  const url = new URL(req.url);
  // Only our own files: not the relay, not Google Fonts, not anything posted.
  if (req.method !== "GET" || url.origin !== self.location.origin) return;
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok) {
          const copy = res.clone();
          // Every room code is a different play.html?room=… URL; keep just one copy of the page.
          const key = req.mode === "navigate" ? "play.html" : req;
          caches.open(CACHE).then((c) => c.put(key, copy));
        }
        return res;
      })
      // ignoreSearch: play.html?room=ABCD should still find the cached play.html.
      .catch(() => caches.match(req, { ignoreSearch: req.mode === "navigate" })),
  );
});
