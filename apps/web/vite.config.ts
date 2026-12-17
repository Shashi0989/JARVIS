import { defineConfig } from "vite";

export default defineConfig({
  server: {
    // Listen on the LAN so the phone can open http://<PC-LAN-IP>:5173 on home Wi-Fi.
    host: true,
    port: 5173,
    strictPort: true,
  },
  preview: {
    host: true,
    port: 4173,
  },
});
