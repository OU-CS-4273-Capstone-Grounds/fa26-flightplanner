import { defineConfig } from "vite";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { dirname } from "node:path";

const docsDir = dirname(fileURLToPath(import.meta.url));
const apiProxyTarget = process.env.API_PROXY_TARGET || "http://localhost:8000";

export default defineConfig({
  base: "/fa26-flightplanner/",

  // During `npm run dev`, forward API calls to the local backend so the
  // browser sees one origin and CORS is not involved. Set API_PROXY_TARGET to use
  // a backend on another port (e.g. when a Docker container already holds 8000).
  server: {
    proxy: {
      "/api": apiProxyTarget,
      "/health": apiProxyTarget,
    },
  },

  build: {
    outDir: "dist",
    emptyOutDir: true,

    rollupOptions: {
      input: {
        main: resolve(docsDir, "index.html"),
        calculations: resolve(docsDir, "calculations.html"),
        teach: resolve(docsDir, "teach.html"),
        charts: resolve(docsDir, "charts.html"),
        weather: resolve(docsDir, "weather.html"),
        map: resolve(docsDir, "map.html"),
      },
    },
  },
});
