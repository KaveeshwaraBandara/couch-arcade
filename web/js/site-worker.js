// Registers the site's service worker (offline page). Only in the built site: during
// `npm run dev` a service worker would get in the way of Vite's live reloading.
export function registerSiteWorker() {
  if (!import.meta.env.PROD || !("serviceWorker" in navigator)) return;
  navigator.serviceWorker.register("sw.js", { scope: "./" }).catch(() => {});
}
