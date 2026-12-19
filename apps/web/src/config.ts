/**
 * Where the API lives. Never hardcode 127.0.0.1: the phone must reach the PC.
 * Default: the same origin that served the page. In development the Vite server
 * forwards /api and /health to the JARVIS server on port 3000 (see vite.config.ts),
 * so the phone only needs http://<PC address>:5173 and no CORS setup.
 * Set VITE_API_BASE_URL in apps/web/.env only to call a server elsewhere.
 */
export function apiBaseUrl(): string {
  const fromEnv = import.meta.env.VITE_API_BASE_URL as string | undefined;
  if (fromEnv && fromEnv.trim().length > 0) {
    return fromEnv.replace(/\/+$/, "");
  }
  return "";
}
