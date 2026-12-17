import { defineConfig } from "vite";

const API_TARGET = process.env["JARVIS_API_TARGET"] ?? "http://localhost:3000";

export default defineConfig({
  server: {
    // Listen on the LAN so the phone can open http://<PC address>:5173 on the same network.
    host: true,
    port: 5173,
    strictPort: true,
    // Forward API calls to the JARVIS server on this PC. The phone talks only to port 5173,
    // so a changing PC address needs no config change.
    proxy: {
      "/api": { target: API_TARGET, changeOrigin: false },
      "/health": { target: API_TARGET, changeOrigin: false },
    },
  },
  preview: {
    host: true,
    port: 4173,
  },
});
