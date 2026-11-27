// Makes the controller installable ("Add to Home Screen") and nicer to hold.

// The service worker only runs in the built site: in `npm run dev` it would cache files
// Vite is still changing.
export function registerServiceWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("controller-sw.js", { scope: "play.html" }).catch(() => {});
}

// Opened from the home screen icon? Then try to keep the phone sideways.
// (Browsers only allow locking orientation in fullscreen apps, so failures are fine.)
export function lockLandscapeIfInstalled() {
  const installed = matchMedia("(display-mode: fullscreen), (display-mode: standalone)").matches;
  if (installed) screen.orientation?.lock?.("landscape").catch(() => {});
}
