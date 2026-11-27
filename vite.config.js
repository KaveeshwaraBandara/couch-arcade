// Vite builds the website in web/ into dist/.
// Each page (index, host, play, screen) is its own entry, so the URLs stay the same as before.
import { defineConfig } from "vite";
import { resolve } from "node:path";

const root = resolve(import.meta.dirname, "web");

// Where the site lives online. Link previews (WhatsApp, Discord…) need full URLs for their
// pictures, so pages say %SITE_URL% and this fills it in. Set SITE_URL to override.
const SITE_URL = (process.env.SITE_URL || "https://kaveeshwarabandara.github.io/couch-arcade/").replace(/\/?$/, "/");
const siteUrl = { name: "site-url", transformIndexHtml: (html) => html.replaceAll("%SITE_URL%", SITE_URL) };
const page = (name) => resolve(root, `${name}.html`);

export default defineConfig({
  root,
  plugins: [siteUrl],
  // A relative base ("./") makes every asset URL relative to the page, so one build works
  // on GitHub Pages under /couch-arcade/, on `vite preview`, and on localhost.
  base: "./",
  server: { port: 5173 },
  preview: { port: 4173 },
  build: {
    outDir: resolve(import.meta.dirname, "dist"),
    emptyOutDir: true,
    rolldownOptions: {
      input: {
        index: page("index"),
        host: page("host"),
        play: page("play"),
        screen: page("screen"),
      },
    },
  },
});
