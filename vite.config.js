import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { VitePWA } from "vite-plugin-pwa";

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
    VitePWA({
      registerType: "autoUpdate",
      includeAssets: ["apple-touch-icon.png"],
      // mcp-login.html (a standalone static page, not part of the React
      // app) must be served as-is - without this, the PWA's service
      // worker treats it as an unknown route and serves the cached app
      // shell (index.html) instead, since that's the default SPA
      // navigation fallback. Workbox matches this against the full
      // request URL (path + query string), not just the pathname, so the
      // regex can't anchor "$" right after ".html" - this page is always
      // reached with query params (client_id, redirect_uri, ...) attached.
      workbox: {
        navigateFallbackDenylist: [/^\/mcp-login\.html/],
      },
      manifest: {
        name: "MyHouse OS",
        short_name: "MyHouse OS",
        description: "Track your home's systems, maintenance, costs, and documents.",
        start_url: "/",
        display: "standalone",
        background_color: "#F5F8F0",
        theme_color: "#16240F",
        icons: [
          { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
          { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
          { src: "/icons/icon-512-maskable.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
        ],
      },
    }),
  ],
  server: {
    host: true,
    port: 5173,
    strictPort: true,
  },
});
